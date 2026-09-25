const path = require('path');
const { execSync } = require('child_process');
const fs = require('fs');

const testCases = [
  { text: "Small pothole on the street corner", category: 'Service Delivery Deficiencies' },
  { text: "Massive sinkhole swallowing cars on highway", category: 'Service Delivery Deficiencies' },
  { text: "Empty wrappers and litter on the sidewalk", category: 'Sanitary & Public Hygiene' },
  { text: "Dead raccoon rotting in the playground", category: 'Sanitary & Public Hygiene' },
  { text: "Toxic chemical spill leaking into the local river", category: 'Sanitary & Public Hygiene' },
  { text: "Noise complaint about loud neighbors at 2 AM", category: 'Sanitary & Public Hygiene' },
  { text: "Street light is out on 5th avenue", category: 'Service Delivery Deficiencies' },
  { text: "Entire neighborhood lost power, transformer blew up", category: 'Service Delivery Deficiencies' },
  { text: "Delay in issuing my drivers license renewal", category: 'Administrative Delays and Maladministration' },
  { text: "Police officer demanded a bribe for traffic violation", category: 'Abuse of Power or Corruption' },
  { text: "Abandoned rusty car sitting on the lawn for a month", category: 'Systemic and Policy Issues' },
  { text: "Major bridge collapse, complete structural failure", category: 'Systemic and Policy Issues' },
  { text: "Zoning board approval for new commercial building construction", category: 'Administrative Delays and Maladministration' },
  { text: "Complete overhaul and replacement of shattered city sidewalk", category: 'Service Delivery Deficiencies' },
  { text: "Investigation into long-term systemic corruption in housing department", category: 'Abuse of Power or Corruption' },
  { text: "Affordable housing application processing delay", category: 'Systemic and Policy Issues' }
];

console.log("# SLA Time Estimations using ML NLP Model\n");
console.log("| Test Case / Issue Description | Estimated Resolution Time (Base SLA) |");
console.log("|-------------------------------|--------------------------------------|");

const scriptPath = path.join(__dirname, 'predict_sla.py');

testCases.forEach(tc => {
  const sanitizedText = `${tc.text} ${tc.category}`.replace(/(["\s'$`\\])/g, '\\$1');
  let baseHours = 0;
  try {
    const output = execSync(`python "${scriptPath}" "${sanitizedText}"`, { encoding: 'utf-8' }).trim();
    baseHours = parseFloat(output).toFixed(1);
  } catch (e) {
    baseHours = "Error";
  }
  
  console.log(`| ${tc.text} | **${baseHours} hours** |`);
});

let maeScore = "Unknown";
try {
  maeScore = fs.readFileSync(path.join(__dirname, '../models/mae_score.txt'), 'utf8').trim();
} catch (e) {}

console.log("\n> **Note on Model Accuracy:**");
console.log("> This ML model predicts the SLA time based on an ensemble of over 320,000 real historical civic tasks ranging from minor littering (3 hours) to massive structural bridge reconstruction (20,000+ hours).");
console.log(`> **Average Margin of Error (MAE):** ± ${maeScore} hours.`);
