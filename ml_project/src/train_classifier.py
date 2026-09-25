import os
import pandas as pd
import numpy as np
import json
import torch
from torch.utils.data import DataLoader, Dataset
from transformers import DistilBertTokenizerFast, DistilBertForSequenceClassification
from torch.optim import AdamW
import torch.nn as nn
from sklearn.model_selection import train_test_split
from sklearn.metrics import f1_score, accuracy_score, classification_report, confusion_matrix
import warnings

warnings.filterwarnings("ignore")

class GrievanceDataset(Dataset):
    def __init__(self, encodings, labels):
        self.encodings = encodings
        self.labels = labels

    def __getitem__(self, idx):
        item = {key: torch.tensor(val[idx]) for key, val in self.encodings.items()}
        item['labels'] = torch.tensor(self.labels[idx])
        return item

    def __len__(self):
        return len(self.labels)

def main():
    print("Loading dataset...")
    df = pd.read_csv('reports/classification_dataset.csv')
    
    # Downsample evenly to keep CPU training fast, but maintain class balance
    # We take 400 samples per class (1200 total)
    min_count = min(df['primary_category'].value_counts())
    sample_size = min(min_count, 400)
    df = df.groupby('primary_category').sample(n=sample_size, random_state=42).reset_index(drop=True)
    
    # Create label mapping
    categories = sorted(df['primary_category'].unique().tolist())
    label2id = {c: i for i, c in enumerate(categories)}
    id2label = {str(i): c for i, c in enumerate(categories)}
    
    os.makedirs('models/distilbert_civic_classifier', exist_ok=True)
    with open('models/label_mapping.json', 'w') as f:
        json.dump(id2label, f, indent=4)
        
    df['label'] = df['primary_category'].map(label2id)
    
    # 80/10/10 Split
    train_df, temp_df = train_test_split(df, test_size=0.2, random_state=42, stratify=df['label'])
    val_df, test_df = train_test_split(temp_df, test_size=0.5, random_state=42, stratify=temp_df['label'])
    
    print(f"TRAIN: {len(train_df)} | VAL: {len(val_df)} | TEST: {len(test_df)}")
    
    # Class weights calculation
    class_counts = train_df['label'].value_counts().sort_index().values
    total_samples = sum(class_counts)
    class_weights = total_samples / (len(categories) * class_counts)
    class_weights_tensor = torch.tensor(class_weights, dtype=torch.float)
    
    print("Tokenizing...")
    tokenizer = DistilBertTokenizerFast.from_pretrained('distilbert-base-uncased')
    train_encodings = tokenizer(train_df['text'].tolist(), truncation=True, padding=True, max_length=128)
    val_encodings = tokenizer(val_df['text'].tolist(), truncation=True, padding=True, max_length=128)
    test_encodings = tokenizer(test_df['text'].tolist(), truncation=True, padding=True, max_length=128)
    
    train_dataset = GrievanceDataset(train_encodings, train_df['label'].tolist())
    val_dataset = GrievanceDataset(val_encodings, val_df['label'].tolist())
    test_dataset = GrievanceDataset(test_encodings, test_df['label'].tolist())
    
    device = torch.device('cuda') if torch.cuda.is_available() else torch.device('cpu')
    print(f"Using device: {device}")
    
    model = DistilBertForSequenceClassification.from_pretrained('distilbert-base-uncased', num_labels=len(categories))
    model.to(device)
    class_weights_tensor = class_weights_tensor.to(device)
    loss_fn = nn.CrossEntropyLoss(weight=class_weights_tensor)
    
    train_loader = DataLoader(train_dataset, batch_size=16, shuffle=True)
    val_loader = DataLoader(val_dataset, batch_size=16)
    test_loader = DataLoader(test_dataset, batch_size=16)
    
    optim = AdamW(model.parameters(), lr=5e-5)
    
    epochs = 3
    print("Starting training...")
    for epoch in range(epochs):
        model.train()
        total_loss = 0
        for batch in train_loader:
            optim.zero_grad()
            input_ids = batch['input_ids'].to(device)
            attention_mask = batch['attention_mask'].to(device)
            labels = batch['labels'].to(device)
            
            outputs = model(input_ids, attention_mask=attention_mask)
            logits = outputs.logits
            loss = loss_fn(logits, labels)
            loss.backward()
            optim.step()
            total_loss += loss.item()
            
        print(f"Epoch {epoch+1}/{epochs} - Avg Loss: {total_loss/len(train_loader):.4f}")
        
    print("Evaluating on TEST SET...")
    model.eval()
    all_preds = []
    all_labels = []
    with torch.no_grad():
        for batch in test_loader:
            input_ids = batch['input_ids'].to(device)
            attention_mask = batch['attention_mask'].to(device)
            labels = batch['labels'].to(device)
            outputs = model(input_ids, attention_mask=attention_mask)
            logits = outputs.logits
            preds = torch.argmax(logits, dim=-1)
            all_preds.extend(preds.cpu().numpy())
            all_labels.extend(labels.cpu().numpy())
            
    acc = accuracy_score(all_labels, all_preds)
    mac_f1 = f1_score(all_labels, all_preds, average='macro')
    wt_f1 = f1_score(all_labels, all_preds, average='weighted')
    
    print("\n=== FINAL EVALUATION ===")
    print(f"Test Accuracy: {acc:.4f}")
    print(f"Test Macro F1: {mac_f1:.4f}")
    print(f"Test Weighted F1: {wt_f1:.4f}")
    
    report = classification_report(all_labels, all_preds, target_names=categories)
    print("\nClassification Report:")
    print(report)
    
    cm = confusion_matrix(all_labels, all_preds)
    print("\nConfusion Matrix:")
    print(cm)
    
    print("\nSaving model...")
    model.save_pretrained('models/distilbert_civic_classifier')
    tokenizer.save_pretrained('models/distilbert_civic_classifier')
    print("Done!")

if __name__ == '__main__':
    main()
