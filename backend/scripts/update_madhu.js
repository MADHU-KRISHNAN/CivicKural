const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const Report = require('../src/models/Report');
const User = require('../src/models/User');

const ML_CATEGORIES = [
  'abandoned_vehicles',
  'alley_lights_out',
  'garbage_carts',
  'graffiti_removal',
  'pot_holes_reported',
  'rodent_baiting',
  'sanitation_code_complaints',
  'street_lights_all_out',
  'street_lights_one_out',
  'tree_debris',
  'tree_trims'
];

async function run() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to DB');

    const madhu = await User.findOne({ name: /madhu/i });
    if (!madhu) {
      console.log('Madhu not found');
      return;
    }

    const reports = await Report.find({ citizenId: madhu._id });
    console.log(`Found ${reports.length} reports for Madhu`);

    for (let i = 0; i < reports.length; i++) {
      const report = reports[i];
      // Assign a random valid ML category for testing, or map it
      const randomCat = ML_CATEGORIES[Math.floor(Math.random() * ML_CATEGORIES.length)];
      report.category = randomCat;
      await report.save();
      console.log(`Updated report ${report.reportId} to ${randomCat}`);
    }

    console.log('Done updating Madhu\'s grievances.');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    mongoose.disconnect();
  }
}

run();
