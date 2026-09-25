import os
import pandas as pd

REPORTS_DIR = 'reports'

if not os.path.exists(REPORTS_DIR):
    os.makedirs(REPORTS_DIR)

mapping_data = [
    {
        'source_dataset': '311-service-requests-abandoned-vehicles.csv',
        'source_service_request_type': 'Abandoned Vehicle Complaint',
        'primary_category': 'INFRASTRUCTURE_SAFETY',
        'mapping_reason': 'Physical hazard / public space issue',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-alley-lights-out.csv',
        'source_service_request_type': 'Alley Light Out',
        'primary_category': 'SERVICE_DELIVERY',
        'mapping_reason': 'Interruption of essential civic service (lighting)',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-garbage-carts.csv',
        'source_service_request_type': 'Garbage Cart Black Maintenance/Replacement',
        'primary_category': 'SANITATION_HYGIENE',
        'mapping_reason': 'Waste management and sanitation',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-graffiti-removal.csv',
        'source_service_request_type': 'Graffiti Removal',
        'primary_category': 'INFRASTRUCTURE_SAFETY',
        'mapping_reason': 'Physical public-environment damage',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-pot-holes-reported.csv',
        'source_service_request_type': 'Pothole in Street',
        'primary_category': 'INFRASTRUCTURE_SAFETY',
        'mapping_reason': 'Physical road infrastructure hazard',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-rodent-baiting.csv',
        'source_service_request_type': 'Rodent Baiting/Rat Complaint',
        'primary_category': 'SANITATION_HYGIENE',
        'mapping_reason': 'Pest control and hygiene issue',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-sanitation-code-complaints.csv',
        'source_service_request_type': 'Sanitation Code Violation',
        'primary_category': 'SANITATION_HYGIENE',
        'mapping_reason': 'Sanitation violation',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-street-lights-all-out.csv',
        'source_service_request_type': 'Street Lights - All/Out',
        'primary_category': 'SERVICE_DELIVERY',
        'mapping_reason': 'Massive lighting service outage',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-street-lights-one-out.csv',
        'source_service_request_type': 'Street Light Out',
        'primary_category': 'SERVICE_DELIVERY',
        'mapping_reason': 'Single lighting service outage',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-tree-debris.csv',
        'source_service_request_type': 'Tree Debris',
        'primary_category': 'INFRASTRUCTURE_SAFETY',
        'mapping_reason': 'Physical hazard blocking paths',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-tree-trims.csv',
        'source_service_request_type': 'Tree Trim',
        'primary_category': 'INFRASTRUCTURE_SAFETY',
        'mapping_reason': 'Physical safety concern from overgrown trees',
        'confidence': 'HIGH',
        'notes': ''
    },
    {
        'source_dataset': '311-service-requests-vacant-and-abandoned-buildings-reported.csv',
        'source_service_request_type': 'Vacant/Abandoned Building',
        'primary_category': 'INFRASTRUCTURE_SAFETY',
        'mapping_reason': 'Dangerous structure / physical hazard',
        'confidence': 'HIGH',
        'notes': ''
    }
]

mapping_df = pd.DataFrame(mapping_data)
mapping_df.to_csv(os.path.join(REPORTS_DIR, '311_to_civic_category_mapping.csv'), index=False)

# Also create the coverage markdown explicitly stating the missing categories
coverage_md = """# Category Coverage Report

## Available Legitimate 311 Examples
* SANITATION_HYGIENE: Abundant
* SERVICE_DELIVERY: Abundant
* INFRASTRUCTURE_SAFETY: Abundant

## Missing Categories (0 legitimate examples)
* ADMINISTRATIVE
* CORRUPTION_ABUSE
* POLICY_SYSTEMIC

**Recommendation**: We will NOT fabricate data for the missing categories. The DistilBERT model will be trained exclusively as a 3-class model (SANITATION_HYGIENE, SERVICE_DELIVERY, INFRASTRUCTURE_SAFETY) until a secondary civic dataset containing legitimate examples for the missing categories is provided.
"""

with open(os.path.join(REPORTS_DIR, 'category_coverage.md'), 'w') as f:
    f.write(coverage_md)

print("Created mapping and coverage reports.")
