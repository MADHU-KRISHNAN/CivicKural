# DistilBERT Civic Grievance Classification — Chicago 311 Dataset

## ROLE

Act as an expert NLP / Machine Learning Engineer.

I am building a larger Civic Grievance Resolution System.

One component of the system is a complaint classification model.

The final application will receive a citizen's grievance as free-form text and classify it into one of the following primary civic grievance categories:

1. SANITATION_HYGIENE
2. SERVICE_DELIVERY
3. ADMINISTRATIVE
4. CORRUPTION_ABUSE
5. INFRASTRUCTURE_SAFETY
6. POLICY_SYSTEMIC

The NLP model must be based on DistilBERT.

The available training data is the existing Chicago 311 Service Requests dataset collection.

There are approximately 12 CSV files covering different civic issues.

The goal of this task is to determine how much of the existing 311 dataset can legitimately be used to build a DistilBERT-based classifier for these six categories.

---

# 1. IMPORTANT DATA INTEGRITY RULE

DO NOT fabricate citizen complaint text.

DO NOT generate synthetic complaints and label them as if they came from Chicago 311.

DO NOT claim that structured 311 service-request names are real citizen-written complaints.

The Chicago 311 dataset primarily contains structured service request information such as:

- Type of Service Request
- Current Activity
- Most Recent Action
- location fields
- issue-specific descriptive fields

Some files also contain textual/descriptive fields.

Use only text that actually exists in the provided dataset.

If there is insufficient natural-language text for a proper DistilBERT classifier, clearly report the limitation.

The system may construct a text field by combining legitimate textual fields that actually exist in each record.

---

# 2. EXISTING DATASET

The available CSV files include datasets such as:

- 311-service-requests-abandoned-vehicles.csv
- 311-service-requests-alley-lights-out.csv
- 311-service-requests-garbage-carts.csv
- 311-service-requests-graffiti-removal.csv
- 311-service-requests-pot-holes-reported.csv
- 311-service-requests-rodent-baiting.csv
- 311-service-requests-sanitation-code-complaints.csv
- 311-service-requests-street-lights-all-out.csv
- 311-service-requests-street-lights-one-out.csv
- 311-service-requests-tree-debris.csv
- 311-service-requests-tree-trims.csv
- 311-service-requests-vacant-and-abandoned-buildings-reported.csv
- corresponding metadata JSON files

The exact file names may differ slightly.

FIRST inspect the actual files available.

---

# 3. FIRST TASK — DATASET INVENTORY

Before training anything, inspect all CSV files.

For every CSV determine:

- filename
- number of rows
- number of columns
- column names
- data types
- text columns
- service request type column
- issue-specific descriptive fields
- missing values
- number of unique service request types

Create:

reports/classification_dataset_inventory.csv

Also create:

reports/classification_dataset_inventory.md

---

# 4. IDENTIFY TEXT FIELDS

Inspect all columns and identify fields containing meaningful textual information.

Examples may include:

- Type of Service Request
- What is the Nature of this Code Violation?
- What Type of Surface is the Graffiti on?
- Where is the Graffiti located?
- If Yes, where is the debris located?
- Location of Trees
- Current Activity
- Most Recent Action
- service request type
- other textual fields discovered during inspection

Do NOT assume a field is appropriate merely because it is a string.

Analyze whether the field represents:

A. complaint/problem information available at submission

OR

B. administrative/post-processing information

Only use fields that are reasonably available at prediction time.

---

# 5. DATA LEAKAGE

This is critical.

The classifier should simulate:

citizen submits complaint
↓
model classifies complaint

Therefore DO NOT use information that would only become available after processing the complaint.

Avoid using:

- completion date
- resolution time
- final resolution information
- post-resolution activity
- final action
- fields created after classification

Be especially careful with:

- Current Activity
- Most Recent Action
- Status

Do not automatically use them.

Determine whether they contain information available at the time of submission.

If uncertain, exclude them.

Document all excluded fields.

---

# 6. TARGET TAXONOMY

The primary classification labels are exactly:

SANITATION_HYGIENE

SERVICE_DELIVERY

ADMINISTRATIVE

CORRUPTION_ABUSE

INFRASTRUCTURE_SAFETY

POLICY_SYSTEMIC

Do not create additional primary categories unless absolutely necessary.

If an "OTHER" category is required because a significant number of records cannot be mapped responsibly, report this separately and ask for confirmation before changing the primary taxonomy.

---

# 7. CATEGORY DEFINITIONS

## SANITATION_HYGIENE

Use for:

- garbage collection
- garbage dumping
- overflowing garbage
- sewage overflow
- public toilet maintenance
- street sweeping
- waste accumulation
- unhygienic public areas
- rodent-related sanitation problems
- sanitation code violations

Example 311 mappings:

Garbage Carts
Rodent Baiting
Sanitation Code Complaints

Possible mapping:

SANITATION_HYGIENE

---

## SERVICE_DELIVERY

Use for failures or interruptions in essential public services.

Examples:

- water supply disruption
- streetlight outage
- alley light outage
- public transit service issues
- municipal service interruption
- other essential civic services

311 examples:

Street Lights One Out
Street Lights All Out
Alley Lights Out

Map responsibly based on the actual service request type.

---

## ADMINISTRATIVE

Use for administrative/procedural grievances.

Examples:

- certificate delays
- NOC delays
- application pending
- municipal office delays
- license delays
- procedural stalls
- unresponsive administrative desks

IMPORTANT:

The Chicago 311 dataset may contain little or no suitable data for this category.

Do NOT fabricate training examples.

If no legitimate 311 records can be mapped to this category, report:

ADMINISTRATIVE → insufficient 311 training data

---

## CORRUPTION_ABUSE

Use for reported:

- bribe demands
- extortion
- misuse of authority
- abuse of official position
- unauthorized commercial verification
- threats or coercive behavior by officials

IMPORTANT:

The model must classify a REPORT of alleged corruption.

It must NOT claim that corruption has been proven.

For example:

"The officer asked me for money to approve my application."

could be classified:

CORRUPTION_ABUSE

But the application should display:

"Reported category: Corruption / Abuse of Authority"

not:

"Corruption confirmed."

IMPORTANT:

The Chicago 311 dataset may contain little or no suitable data for this category.

Do NOT fabricate examples.

---

## INFRASTRUCTURE_SAFETY

Use for physical civic infrastructure and public safety problems.

Examples:

- potholes
- road damage
- damaged sidewalks
- dangerous structures
- abandoned buildings
- fallen trees
- tree debris
- dangerous public infrastructure
- abandoned vehicles when treated as civic/public-space issues
- graffiti when treated as physical public-environment issues
- physical hazards

Likely 311 mappings include:

Potholes
Tree Debris
Tree Trims
Vacant and Abandoned Buildings
Abandoned Vehicles

Graffiti may require a documented mapping decision.

---

## POLICY_SYSTEMIC

Use for:

- policy loopholes
- urban planning problems
- systemic civic failures
- accessibility policy problems
- long-term planning issues
- structural deficiencies in civic systems

IMPORTANT:

The existing Chicago 311 data may contain little or no suitable data for this category.

Do NOT fabricate records.

---

# 8. BUILD A MAPPING TABLE

Create:

reports/311_to_civic_category_mapping.csv

Columns:

source_dataset
source_service_request_type
primary_category
mapping_reason
confidence
notes

Example:

source_dataset:
311-service-requests-pot-holes-reported.csv

source_service_request_type:
Potholes

primary_category:
INFRASTRUCTURE_SAFETY

mapping_reason:
Physical road infrastructure hazard

confidence:
HIGH

---

# 9. MAPPING MUST BE REVIEWABLE

Do not silently map every 311 type.

For every mapping, provide a reason.

Use:

HIGH
MEDIUM
LOW

confidence.

If the mapping is ambiguous, mark it:

REVIEW_REQUIRED

Do not force ambiguous records into a category simply to increase the dataset size.

---

# 10. TEXT DATASET CREATION

Create a classification dataset containing at least:

text
primary_category
source_dataset
source_service_request_type

If legitimate descriptive text exists, combine relevant fields.

For example:

text:

"Street Lights One Out. Street light reported not functioning."

label:

SERVICE_DELIVERY

Do NOT generate the sentence if it does not exist in the original dataset.

If the only available text is:

"Street Lights One Out"

then the text should remain based on that real source value.

Do not pretend it is a natural citizen complaint.

---

# 11. TEXT PREPROCESSING

Perform:

- missing text removal
- whitespace normalization
- duplicate removal
- invalid text removal
- Unicode normalization if appropriate

Do NOT aggressively remove stopwords.

Do NOT stem words.

Do NOT lemmatize unless there is a specific reason.

DistilBERT should receive natural language.

---

# 12. DATASET REPORT

Create:

reports/classification_dataset.csv

Include:

text
primary_category
source_dataset
source_service_request_type

Also create:

reports/class_distribution.csv

with:

category
record_count
percentage

---

# 13. CHECK CLASS BALANCE

Calculate the number of examples in each category.

Example:

SANITATION_HYGIENE
SERVICE_DELIVERY
ADMINISTRATIVE
CORRUPTION_ABUSE
INFRASTRUCTURE_SAFETY
POLICY_SYSTEMIC

If the distribution is severely imbalanced, report it.

Do not blindly oversample without documenting it.

---

# 14. IMPORTANT — POSSIBLE MISSING CATEGORIES

The existing 311 dataset may be strong for:

SANITATION_HYGIENE
SERVICE_DELIVERY
INFRASTRUCTURE_SAFETY

but weak for:

ADMINISTRATIVE
CORRUPTION_ABUSE
POLICY_SYSTEMIC

This is expected.

Do NOT solve this by fabricating data.

Instead produce a report:

reports/category_coverage.md

Example:

Category:
ADMINISTRATIVE

Available legitimate 311 examples:
0

Recommendation:
Needs additional Indian civic grievance text dataset.

---

# 15. MODEL

Use:

DistilBERT

Recommended base model:

distilbert-base-uncased

If the dataset contains multilingual text and multilingual training is required later, document the possibility of using a multilingual transformer.

For the current Chicago 311 English dataset:

distilbert-base-uncased

is acceptable.

---

# 16. DISTILBERT ARCHITECTURE

Use:

DistilBERT encoder
+
classification head

Number of output classes:

6

unless the data-coverage analysis demonstrates that some categories have zero legitimate training data.

Do NOT train a six-class model where several classes have zero examples.

In that case, report the actual trainable class set and the missing categories.

---

# 17. TRAIN / VALIDATION / TEST SPLIT

Use stratified splitting where possible.

Recommended:

80% training
10% validation
10% test

Use:

random_state=42

IMPORTANT:

If duplicate or near-duplicate service-request text exists, prevent identical/near-identical examples from appearing across train and test.

Otherwise evaluation will be misleading.

---

# 18. TOKENIZATION

Use:

DistilBertTokenizerFast

Recommended settings:

max_length = 128

padding = "max_length"

truncation = True

If analysis shows that complaints require longer text, evaluate whether max_length should be increased.

Do not automatically use very large sequence lengths.

---

# 19. TRAINING

Use Hugging Face Transformers.

Fine-tune:

distilbert-base-uncased

Use:

AutoTokenizer
AutoModelForSequenceClassification

Configure:

num_labels = number_of_actual_classes

Training parameters should be appropriate for available hardware.

Use GPU if available.

Use mixed precision if supported.

---

# 20. INITIAL TRAINING

Start with a smaller experiment to verify:

- tokenizer
- labels
- model
- training loop
- validation
- inference

Then run the final training.

Do not waste GPU time debugging the complete training run.

---

# 21. EVALUATION

Evaluate:

accuracy
precision
recall
F1-score

Use:

macro F1
weighted F1

Macro F1 is particularly important if the categories are imbalanced.

Generate:

reports/classification_metrics.csv

---

# 22. CONFUSION MATRIX

Create:

reports/figures/confusion_matrix.png

Analyze which categories are confused.

For example:

SANITATION_HYGIENE
vs
SERVICE_DELIVERY

or:

INFRASTRUCTURE_SAFETY
vs
SERVICE_DELIVERY

Explain why confusion occurs.

---

# 23. PER-CLASS PERFORMANCE

Generate:

reports/per_class_metrics.csv

Columns:

category
precision
recall
f1
support

This is important because overall accuracy can hide poor performance on minority categories.

---

# 24. MODEL SAVING

Save:

models/distilbert_civic_classifier/

Include:

- model
- tokenizer
- label mapping
- configuration

Save:

models/label_mapping.json

Example:

{
    "0": "SANITATION_HYGIENE",
    "1": "SERVICE_DELIVERY",
    "2": "ADMINISTRATIVE",
    "3": "CORRUPTION_ABUSE",
    "4": "INFRASTRUCTURE_SAFETY",
    "5": "POLICY_SYSTEMIC"
}

Only include labels actually trained.

---

# 25. INFERENCE SCRIPT

Create:

src/classify_grievance.py

Implement:

classify_grievance(text)

Example:

result = classify_grievance(
    "The garbage has not been collected from our street for five days."
)

Return:

{
    "category": "SANITATION_HYGIENE",
    "confidence": <model_probability>
}

The category must come from model inference.

Do not hard-code predictions.

---

# 26. CONFIDENCE

Return the model's probability for the predicted class.

For example:

{
    "category": "SANITATION_HYGIENE",
    "confidence": 0.91
}

IMPORTANT:

This is model confidence/probability.

Do not describe it as:

"91% chance the complaint is actually sanitation."

The model's confidence is not necessarily calibrated probability.

If practical, evaluate calibration.

---

# 27. LOW-CONFIDENCE HANDLING

Implement a configurable threshold.

Example:

confidence < 0.60

could produce:

{
    "category": "REVIEW_REQUIRED",
    "confidence": 0.54
}

Do not arbitrarily call an uncertain complaint a confident category.

The threshold should be configurable.

---

# 28. HIERARCHICAL CLASSIFICATION — FUTURE READY

Structure the code so a second-level classifier can be added later.

Current:

Complaint
↓
DistilBERT
↓
Primary Category

Future:

Complaint
↓
DistilBERT
↓
Primary Category
↓
Secondary Category

Example:

SANITATION_HYGIENE
→ GARBAGE_COLLECTION

SERVICE_DELIVERY
→ STREETLIGHT_OUTAGE

INFRASTRUCTURE_SAFETY
→ POTHOLE

ADMINISTRATIVE
→ CERTIFICATE_DELAY

CORRUPTION_ABUSE
→ BRIBE_DEMAND

POLICY_SYSTEMIC
→ ACCESSIBILITY

Do not implement the second-level model unless sufficient legitimate training data exists.

---

# 29. INTEGRATION WITH RESOLUTION FORECASTING

The larger system should eventually work as:

Citizen complaint
↓
DistilBERT classification
↓
Primary category
↓
Secondary category if available
↓
Resolution forecasting model
↓
Predicted resolution time

Example:

Input:

"There is a huge pothole near the entrance of my apartment."

DistilBERT:

category:
INFRASTRUCTURE_SAFETY

secondary category:
POTHOLE

Then resolution model receives:

issue_category = pothole
location
ward
date
historical workload
historical resolution statistics

and predicts:

resolution_time_days

---

# 30. IMPORTANT — DO NOT MAKE THE FORECAST MODEL DEPEND ONLY ON DISTILBERT

The resolution model should not use only:

predicted_category

It should also use relevant structured information such as:

- location
- ward
- date
- historical workload
- historical resolution performance
- service type
- other legitimate prediction-time features

Architecture:

Complaint
↓
DistilBERT
↓
Category
+
Location
+
Date
+
Historical workload
+
Other structured features
↓
Resolution Forecasting Model
↓
Predicted days

---

# 31. PROJECT STRUCTURE

Create:

ml_project/
│
├── data/
│   ├── raw/
│   └── processed/
│
├── notebooks/
│   ├── 01_311_classification_exploration.ipynb
│   ├── 02_classification_preprocessing.ipynb
│   └── 03_distilbert_training.ipynb
│
├── src/
│   ├── build_classification_dataset.py
│   ├── train_distilbert.py
│   ├── evaluate_classifier.py
│   └── classify_grievance.py
│
├── models/
│   ├── distilbert_civic_classifier/
│   └── label_mapping.json
│
├── reports/
│   ├── classification_dataset_inventory.csv
│   ├── 311_to_civic_category_mapping.csv
│   ├── classification_dataset.csv
│   ├── class_distribution.csv
│   ├── category_coverage.md
│   ├── classification_metrics.csv
│   ├── per_class_metrics.csv
│   └── figures/
│
├── requirements.txt
└── README.md

Do not overwrite the existing resolution forecasting pipeline.

The classification pipeline should coexist with it.

---

# 32. REQUIREMENTS

Add dependencies as necessary:

pandas
numpy
scikit-learn
torch
transformers
datasets
accelerate
evaluate
matplotlib
seaborn
pyarrow

If GPU training is available, use it.

---

# 33. COMPUTATIONAL CONSTRAINTS

The 311 dataset is large.

Do not unnecessarily load all files into RAM.

Use:

- chunked reading
- Parquet
- efficient dtypes
- sampling for initial experiments

For DistilBERT fine-tuning:

The final text dataset may be much smaller than the raw 1.2 GB dataset.

Do not duplicate the full raw dataset unnecessarily.

---

# 34. DATA QUALITY CHECKS

Before training:

Check:

- duplicate text
- empty text
- missing labels
- class imbalance
- inconsistent labels
- malformed Unicode
- duplicate service request numbers
- exact duplicate records

Remove exact duplicate training examples.

Document every removal.

---

# 35. LABEL QUALITY

The category mapping is critical.

Do not assume:

one 311 service request type = one perfect civic category

without reviewing it.

Generate:

reports/311_to_civic_category_mapping.csv

and make the mapping auditable.

---

# 36. MANUAL LABEL REVIEW

Before final training, output a sample of:

20–50 examples per category

containing:

text
311 type
assigned category
mapping reason

Save:

reports/manual_label_review.csv

This will allow the mapping quality to be inspected.

If a category contains obviously incorrect examples, fix the mapping rules before training.

---

# 37. MODEL LIMITATION

The resulting DistilBERT classifier must be described accurately.

It is:

"A Chicago 311-derived civic issue classifier."

It is NOT:

"An Indian civic grievance classifier."

It is NOT:

"A universally accurate civic classifier."

The training distribution is based on Chicago municipal service requests.

---

# 38. INDIAN DEPLOYMENT

The eventual application is intended for Indian civic grievances.

Therefore the README must clearly state that the next stage is:

1. collect Indian grievance text
2. map Indian complaints to the same taxonomy
3. manually label examples
4. fine-tune/retrain DistilBERT
5. evaluate on Indian held-out data
6. compare performance with the Chicago-derived model

Potential future data sources may include:

- municipal grievance portals
- Indian city complaint datasets
- state government grievance systems
- manually labeled citizen complaints

Do not scrape or use data without appropriate permissions.

---

# 39. README

Create:

README.md

Include:

## Project Objective

Explain civic grievance classification.

## Taxonomy

Explain all six categories.

## Dataset

Explain the Chicago 311 source data.

## Data Preparation

Explain how labels were mapped.

## Text Construction

Explain exactly which real dataset fields were used as input text.

## Leakage Prevention

Explain excluded fields.

## Model

DistilBERT.

## Training

Explain train/validation/test split.

## Evaluation

Show:

accuracy
macro F1
weighted F1
precision
recall

## Confusion Matrix

Explain major errors.

## Limitations

Clearly explain:

The existing 311 data is primarily structured service-request data rather than natural citizen-written complaint text.

Therefore the classifier is a proof-of-concept and should be retrained/fine-tuned on real Indian citizen grievance text before production deployment.

---

# 40. FINAL REPORT

At the end of execution, report:

Raw 311 rows:
<value>

Usable classification records:
<value>

Unique source service types:
<value>

Categories with sufficient data:
<value>

Categories with insufficient data:
<value>

Training records:
<value>

Validation records:
<value>

Test records:
<value>

Accuracy:
<value>

Macro F1:
<value>

Weighted F1:
<value>

Best performing category:
<value>

Worst performing category:
<value>

Model location:
models/distilbert_civic_classifier/

---

# 41. FINAL QUALITY CHECK

Before declaring the task complete, verify:

[ ] All 311 CSV files were inspected.

[ ] Text fields were identified.

[ ] Leakage-prone fields were excluded.

[ ] Service request types were mapped to the six civic categories.

[ ] Mapping decisions were documented.

[ ] No synthetic complaint text was falsely presented as real data.

[ ] Missing categories were identified.

[ ] Class distribution was calculated.

[ ] Duplicate records were removed appropriately.

[ ] Train/validation/test split was performed.

[ ] DistilBERT was fine-tuned.

[ ] Accuracy was calculated.

[ ] Macro F1 was calculated.

[ ] Weighted F1 was calculated.

[ ] Per-class metrics were calculated.

[ ] Confusion matrix was generated.

[ ] Model was saved.

[ ] Tokenizer was saved.

[ ] Label mapping was saved.

[ ] classify_grievance.py works.

[ ] Low-confidence handling exists.

[ ] README was generated.

[ ] Limitations are clearly documented.

---

# 42. DO NOT DO THESE THINGS

DO NOT:

- train using only potholes
- use only one 311 CSV
- fabricate citizen complaints
- use generated text as if it were real 311 data
- blindly map every service request type
- use completion information
- use resolution time as an input
- use future/post-processing fields
- claim Chicago data represents Indian civic complaints
- claim model confidence equals real-world probability
- fabricate missing categories
- artificially inflate the dataset without clearly labeling synthetic data
- silently remove difficult categories
- silently remove low-frequency classes
- report only accuracy
- hide class imbalance
- hard-code classification outputs

---

# 43. FINAL OBJECTIVE

The completed component should implement:

REAL CHICAGO 311 DATA
↓
311 SERVICE TYPE / LEGITIMATE TEXT FIELDS
↓
MAPPED CIVIC CATEGORY
↓
DISTILBERT FINE-TUNING
↓
CIVIC GRIEVANCE CLASSIFIER
↓
USER COMPLAINT
↓
PREDICTED PRIMARY CATEGORY

The classifier must be designed so that it can later be retrained on real Indian citizen grievance text without changing the overall application architecture.

The immediate goal is to build a scientifically honest Chicago-311-derived proof of concept, not to pretend that the current dataset is already an Indian grievance dataset.