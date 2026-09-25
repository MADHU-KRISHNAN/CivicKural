const mongoose = require('mongoose');
require('dotenv').config({ path: __dirname + '/../.env' });
const Report = require('../src/models/Report');

const categoryMapping = {
  'tree_trims': 'INFRASTRUCTURE_SAFETY',
  'pot_holes_reported': 'INFRASTRUCTURE_SAFETY',
  'street_lights_all_out': 'INFRASTRUCTURE_SAFETY',
  'abandoned_vehicles': 'SERVICE_DELIVERY',
  'graffiti_removal': 'SERVICE_DELIVERY',
  'rodent_baiting': 'SANITATION_HYGIENE',
  'garbage_carts': 'SANITATION_HYGIENE',
  'sanitation_code_violations': 'SANITATION_HYGIENE',
  'street_cut_complaints': 'INFRASTRUCTURE_SAFETY',
  'alley_light_out': 'INFRASTRUCTURE_SAFETY'
};

const validCategories = [
  'SANITATION_HYGIENE',
  'SERVICE_DELIVERY',
  'INFRASTRUCTURE_SAFETY',
  'ADMINISTRATIVE',
  'CORRUPTION_ABUSE',
  'POLICY_SYSTEMIC'
];

async function fixCategories() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');
    
    const reports = await Report.find();
    let updatedCount = 0;

    for (const report of reports) {
      if (!validCategories.includes(report.category)) {
        console.log(`Fixing report ${report._id} with invalid category: ${report.category}`);
        const mapped = categoryMapping[report.category] || 'SERVICE_DELIVERY';
        await Report.updateOne({ _id: report._id }, { $set: { category: mapped } });
        updatedCount++;
      }
    }

    console.log(`Successfully fixed ${updatedCount} reports.`);
    process.exit(0);
  } catch (error) {
    console.error('Error fixing categories:', error);
    process.exit(1);
  }
}

fixCategories();
