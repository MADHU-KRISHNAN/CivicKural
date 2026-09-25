import sys
import json
import torch
import warnings
import os
from transformers import DistilBertTokenizerFast, DistilBertForSequenceClassification

# Suppress HuggingFace/PyTorch warnings to keep stdout clean for Node.js
warnings.filterwarnings("ignore")
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3' 

def classify_grievance(text):
    # Paths relative to the ml_project root
    model_dir = os.path.join(os.path.dirname(__file__), '../models/distilbert_civic_classifier')
    mapping_path = os.path.join(os.path.dirname(__file__), '../models/label_mapping.json')
    
    tokenizer = DistilBertTokenizerFast.from_pretrained(model_dir)
    model = DistilBertForSequenceClassification.from_pretrained(model_dir)
    
    with open(mapping_path, 'r') as f:
        id2label = json.load(f)
        
    inputs = tokenizer(text, return_tensors="pt", truncation=True, padding=True, max_length=128)
    
    with torch.no_grad():
        logits = model(**inputs).logits
        
    probs = torch.nn.functional.softmax(logits, dim=-1)
    confidence, predicted_class_id = torch.max(probs, dim=-1)
    
    category = id2label[str(predicted_class_id.item())]
    
    return {
        "category": category,
        "method": "distilbert",
        "confidence": round(confidence.item(), 4)
    }

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No text provided"}))
        sys.exit(1)
        
    text = sys.argv[1]
    
    try:
        result = classify_grievance(text)
        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
