# 📋 CivicKural — Test Grievance Data & Authentication Directory

This guide provides **ready-to-use realistic test grievances** and **full login credentials** for all user roles (Citizen, Admin, Supervisor, Field Staff). Use these test scenarios to report complaints in the CivicKural UI and verify how they appear with accurate categorization, SLA forecasting, and department assignment in **"My Grievances"**.

---

## 🔐 1. Complete Login Credentials Directory

All accounts are pre-seeded in your local MongoDB (`mongodb://127.0.0.1:27017/samvad-civic-connect`).
* **Universal Demo Password:** `password123` *(or `CivicKural#2026!`)*

### A. Citizen Users (Grievance Filers)
| Name | Email | Password | Role / Access Area |
| :--- | :--- | :--- | :--- |
| **Madhu Krishnan** *(Default)* | `citizen@example.com` | `password123` | [Citizen Dashboard](/dashboard) & [Report Issue](/report) |
| **Neha Patel** | `neha@example.com` | `password123` | Citizen Dashboard & Community Feed |
| **Sanjay Verma** | `sanjay@example.com` | `password123` | Citizen Dashboard & Community Feed |
| **Anita Desai** | `anita@example.com` | `password123` | Citizen Dashboard & Community Feed |
| **Rahul Mehra** | `rahul@example.com` | `password123` | Citizen Dashboard & Community Feed |

### B. Municipal Administrator (Executive Oversight)
| Name | Email | Password | Department & Access |
| :--- | :--- | :--- | :--- |
| **Admin Control Officer** | `admin@civickural.gov.in` | `password123` | **Grievance Redressal Cell**<br>Access: [Admin Issues Table](/admin/issues) & Heatmaps |

### C. Department Supervisors (Tier 2 Management)
| Name | Email | Password | Assigned Department |
| :--- | :--- | :--- | :--- |
| **Supervisor Manoj Tiwary** | `manoj.roads@civickural.gov.in` | `password123` | **Roads & Highways Dept** |
| **Supervisor Anil Kapoor** | `anil.parks@civickural.gov.in` | `password123` | **Parks & Gardens Dept** |
| **Director Alok Nath** | `alok.jal@civickural.gov.in` | `password123` | **Jal Board & Utility Services** |

### D. Field Staff & Inspectors (Tier 1 Ground Action)
| Name | Email | Password | Department & Supervisor |
| :--- | :--- | :--- | :--- |
| **Inspector Rajesh Kumar** | `rajesh.mod@civickural.gov.in` | `password123` | **Sanitation Board** *(Reports to Manoj Tiwary)* |
| **Engineer Suresh Menon** | `suresh.pwd@civickural.gov.in` | `password123` | **Public Works Dept (PWD)** *(Reports to Manoj Tiwary)* |
| **Officer Amit Joshi** | `amit.traffic@civickural.gov.in` | `password123` | **Traffic Police & PWD** *(Reports to Manoj Tiwary)* |
| **Inspector Sameer Khan** | `sameer.pcb@civickural.gov.in` | `password123` | **Pollution Control Board** *(Reports to Anil Kapoor)* |
| **Engineer Ravi Teja** | `ravi.elec@civickural.gov.in` | `password123` | **Electricity Board** *(Reports to Anil Kapoor)* |
| **Dr. Sunita Rao** | `sunita.animal@civickural.gov.in` | `password123` | **Animal Control Board** *(Reports to Anil Kapoor)* |
| **Inspector Karan Singh** | `karan.vigilance@civickural.gov.in` | `password123` | **Vigilance & Anti-Corruption Bureau** |
| **Officer Priya Desai** | `priya.pr@civickural.gov.in` | `password123` | **PR & Grievance Cell** |

---

## 📝 2. Realistic Test Grievance Scenarios

Copy and paste these exact titles and descriptions into **[Report Issue](http://localhost:5173/report)**. Each scenario contains specific municipal keywords that activate CivicKural's **AI Triaging Engine** and **Chicago 311 ML Forecasting Model**.

---

### Scenario 1: Infrastructure & Road Safety (`INFRASTRUCTURE_SAFETY`)
*Best for testing: PWD routing, pothole hazard detection, and rapid repair SLA.*

* **Title:**
  ```text
  Severe Deep Pothole and Broken Asphalt on 4th Main Road Near Bus Stop
  ```
* **Description:**
  ```text
  A 2-foot wide and 8-inch deep crater has formed right before the 4th Main Road bus stand. Multiple two-wheelers have slipped and lost balance during evening peak hours. Sub-base gravel is exposed and rainwater fills the depression making it invisible at night. Urgent patching and asphalt resurfacing required before serious accidents occur.
  ```
* **Address / Landmark:** `4th Main Road, Near Gandhipuram Bus Stand, Ward 12`
* **What you will see in "My Grievances":**
  * **Badge:** `Infrastructure Safety` (Blue/Slate)
  * **Status:** `Reported` / `Submitted`
  * **SLA Forecast:** ~48–72h baseline resolution (reduced by 15% if Trust Score ≥ 80%)
  * **Assigned Department:** Public Works Dept (PWD) / Roads & Highways

---

### Scenario 2: Sanitation & Public Health (`SANITATION_HYGIENE`)
*Best for testing: Sanitation Board dispatch and community cleanliness tracking.*

* **Title:**
  ```text
  Uncollected Garbage and Overflowing Municipal Dumpster on 7th Cross
  ```
* **Description:**
  ```text
  The municipal solid waste bin on 7th Cross has not been cleared for over four days. Organic waste has spilled across 15 meters of the street, attracting stray animals and creating foul stench for adjacent apartment blocks. Monsoon drains are getting blocked by plastic debris. Immediate compactor truck dispatch needed.
  ```
* **Address / Landmark:** `7th Cross, Sector 4 Residential Layout, Near Mother Teresa Park`
* **What you will see in "My Grievances":**
  * **Badge:** `Sanitation & Hygiene` (Green)
  * **Status:** `Reported`
  * **SLA Forecast:** ~24–48h expected resolution
  * **Assigned Department:** Sanitation Board / Health Officer Inspector Rajesh Kumar

---

### Scenario 3: Critical Utility & Water Supply (`SERVICE_DELIVERY`)
*Best for testing: High-urgency utility dispatch and outage tracking.*

* **Title:**
  ```text
  Main Distribution Pipeline Burst Causing Severe Drinking Water Outage
  ```
* **Description:**
  ```text
  The primary drinking water pipe along Nehru Avenue ruptured this morning at 6:00 AM. Thousands of gallons of potable water are gushing into the storm drain while residential blocks 14 to 18 have zero tap pressure. Over 300 households are without drinking water supply. Urgent emergency valve shutdown and pipe replacement requested.
  ```
* **Address / Landmark:** `Nehru Avenue, Near Overhead Tank, Sector 15`
* **What you will see in "My Grievances":**
  * **Badge:** `Service Delivery` (Cyan/Blue)
  * **Priority:** `Critical` / `High`
  * **SLA Forecast:** ~12–24h expedited resolution window
  * **Assigned Department:** Jal Board & Utility Services

---

### Scenario 4: Administrative Delay & Bureaucracy (`ADMINISTRATIVE`)
*Best for testing: Citizen charter tracking, document issuance delays, and escalation.*

* **Title:**
  ```text
  Unreasonable Delay in Birth Certificate Issuance - Application #BC-99214
  ```
* **Description:**
  ```text
  Submitted application #BC-99214 for child birth certificate on 15th October with all hospital receipts and fee payment verified. The mandatory 7-day citizen charter SLA has expired over 3 weeks ago. Zonal revenue clerk reports file is pending signature without any pending objections or queries. Request administrative clearance.
  ```
* **Address / Landmark:** `Zone 3 Municipal Corporation Civic Center, Counter 4`
* **What you will see in "My Grievances":**
  * **Badge:** `Administrative` (Purple)
  * **Status:** `Reported`
  * **SLA Forecast:** ~72–96h citizen charter turnaround
  * **Assigned Department:** E-Governance & Public Relations

---

### Scenario 5: Anti-Corruption & Vigilance (`CORRUPTION_ABUSE`)
*Best for testing: Confidential triage, high-priority integrity alerts, and vigilance routing.*

* **Title:**
  ```text
  Demand for Cash Bribe to Release Approved Building Plan NOC
  ```
* **Description:**
  ```text
  Town Planning inspector at Ward Office demanded an unauthorized cash payment of 15,000 INR outside the official portal to stamp and issue the Fire & Structural NOC for residential renovation permit (Ref #TP-4402). All statutory fees were already paid online with government treasury receipts attached.
  ```
* **Address / Landmark:** `Ward 8 Town Planning Office, Ground Floor Counter`
* **What you will see in "My Grievances":**
  * **Badge:** `Corruption & Abuse` (Red/Amber)
  * **Priority:** `Critical`
  * **SLA Forecast:** Fast-tracked 16h confidential review
  * **Assigned Department:** Vigilance & Anti-Corruption Bureau (Inspector Karan Singh)

---

### Scenario 6: Systemic Urban Policy & Accessibility (`POLICY_SYSTEMIC`)
*Best for testing: Public advocacy, community upvoting, and long-term urban planning.*

* **Title:**
  ```text
  Absence of Wheelchair Accessibility Ramp at Primary Health Center
  ```
* **Description:**
  ```text
  The newly constructed public health clinic on 12th Street has 6 steep concrete steps at the main entrance with no handicap ramp or tactile paving. Elderly and wheelchair-bound citizens are unable to enter for medication and vaccinations without being physically carried. Violates Rights of Persons with Disabilities Act guidelines.
  ```
* **Address / Landmark:** `12th Street Community Health Center, Near Civic Plaza`
* **What you will see in "My Grievances":**
  * **Badge:** `Policy / Systemic` (Indigo)
  * **Status:** `Reported`
  * **Community Upvoting:** Enabled for community co-sponsorship
  * **Assigned Department:** Urban Planning & PWD

---

## 🔬 3. Understanding the "My Grievances" Dashboard Output

When you open **[My Grievances](http://localhost:5173/dashboard)** or click **[View Details](http://localhost:5173/issues)** on any ticket, CivicKural displays mathematically grounded governance indicators:

```mermaid
flowchart LR
    A["Grievance Submission<br>(Text / Voice / GPS)"] --> B["AI Hybrid Triager<br>(Category & Urgency)"]
    B --> C["Chicago 311 ML Model<br>(Baseline Resolution Time)"]
    C --> D{"Trust Score & Community Boost"}
    D -- "Trust Score ≥ 80%" --> E["-15% SLA Time"]
    D -- "Community Upvotes > 5" --> F["-10% SLA Time"]
    E & F --> G["Adjusted SLA Target Date<br>+ Active Countdown Timer"]
    G --> H["Department Staff Auto-Assigned"]
```

1. **Auto-Categorized Category Badge:** Dynamic tag (`INFRASTRUCTURE_SAFETY`, `SANITATION_HYGIENE`, `SERVICE_DELIVERY`, etc.) derived from lexical keyword classification and ML feature vectors.
2. **Chicago 311 SLA Resolution Engine:**
   * **Baseline SLA:** Looked up from empirical municipal resolution duration baselines (e.g., Pot holes reported $\approx$ 108.7h, Sanitation complaints $\approx$ 230.4h, Systemic policy $\approx$ 720h).
   * **Trust Score Modifier:** High-trust citizens ($\ge 80\%$) receive an automatic **15% SLA duration reduction**.
   * **Civic Upvote Factor:** Community reports exceeding 5 upvotes gain an additional **10% acceleration**.
3. **Hierarchy & Dispatch:** Shows the assigned Field Inspector (Tier 1) and their supervising Municipal Officer (Tier 2).

---

## 🚀 4. Step-by-Step Verification Walkthrough

1. **Log in as Citizen:**
   * Go to [http://localhost:5173/login](http://localhost:5173/login).
   * Enter `citizen@example.com` / `password123`.
2. **File a Grievance:**
   * Click **"Report Issue"** in the top navigation or go to [http://localhost:5173/report](http://localhost:5173/report).
   * Paste any scenario title and description from Section 2 above.
   * Notice how the category badge updates automatically in real-time as you type!
   * Click **"Submit Grievance"**.
3. **Verify in "My Grievances":**
   * Go to **[Dashboard](http://localhost:5173/dashboard)**.
   * Your new issue will appear at the top of the feed with its status badge, category, and real-time SLA countdown clock.
4. **Verify in Admin Portal:**
   * Log out and log in as `admin@civickural.gov.in` / `password123`.
   * Open **[Admin Issues Table](http://localhost:5173/admin/issues)** to see how the municipal administrator views the new ticket and department routing.
5. **Verify as Field Staff:**
   * Log out and log in as `suresh.pwd@civickural.gov.in` / `password123` (for Road/PWD issues) or `rajesh.mod@civickural.gov.in` (for Sanitation issues).
   * View the issue directly in the **Staff Task Queue** ready for resolution updates!
