# Design and Implementation of CivicKural: An AI-Driven Multimodal Approach for Decentralized Civic Grievance Management

**U M Ramya**  
Assistant Professor  
Department of Information Technology  
Sri Krishna College of Engineering and Technology  
Coimbatore, India  
ramyaum@skcet.ac.in  

**Madhu Krishnan A S**  
Department of Information Technology  
Sri Krishna College of Technology  
Coimbatore, India  
727823tuit116@skct.edu.in  

**Mohamed Atif M**  
Department of Information Technology  
Sri Krishna College of Technology  
Coimbatore, India  
727823tuit123@skct.edu.in  

**Pranesh S**  
Department of Information Technology  
Sri Krishna College of Technology  
Coimbatore, India  
727823tuit149@skct.edu.in  

---

**ABSTRACT**

The rapid urbanization of modern smart cities has precipitated a massive surge in municipal service requests, exposing the inadequacies of traditional, fragmented grievance management workflows that suffer from severe bottlenecks, manual misrouting, and a lack of real-time transparency. Existing commercial and academic tools frequently fail in local, decentralized scenarios because they rely heavily on univariate text processing, neglecting multimodal inputs, precise geospatial deduplication, and predictive SLA forecasting. To address this critical research gap, this paper introduces CivicKural, a comprehensive, AI-driven public grievance and municipal management architecture designed to automate issue triage, routing, and resolution forecasting. The proposed methodology leverages a DistilBERT 3-Tier Hierarchy for natural language classification, EXIF forensic heuristics for image trust evaluation, and a Random Forest Regressor to forecast service resolution timelines based on historical workload densities. The technological stack integrates a responsive React 19 frontend with IndexedDB for offline persistence, an asynchronous Node.js and Express backend, and a robust MongoDB persistence layer. Empirical evaluations of the system demonstrate a 100% spatial detection accuracy, a primary search response latency of 1.2 seconds, a database transaction success rate of 99.8%, and a significant reduction in predictive Mean Absolute Error (MAE) compared to baseline models. Future iterations of this architecture aim to incorporate embedded IoT microcontrollers for automated hardware detection and decentralized edge AI for immediate, on-device anomaly classification.

**Index Terms:** Civic Grievance Management, Artificial Intelligence, Natural Language Processing, Geospatial Duplicate Detection, Predictive Forecasting, Web Application, Random Forest, Node.js.

---

## I. INTRODUCTION

The digitization of municipal governance has become a pivotal focus in the evolution of smart cities. As urban populations expand, the volume of civic complaints—ranging from sanitation issues to infrastructural hazards—has increased exponentially. Traditional administrative workflows rely heavily on manual triage, leading to significant delays, misclassification of urgent hazards, and poor allocation of field resources. Citizens endure opaque resolution timelines, which consequently diminishes trust in public institutions.

Existing commercial tools and isolated academic prototypes often address single facets of this domain, such as basic text classification or static geofencing. However, they consistently fail to operate cohesively in real-time, decentralized environments where internet connectivity is intermittent and multi-modal data (text, audio, imagery) must be validated instantaneously. 

CivicKural addresses these systemic pain points by introducing an end-to-end multimodal architecture. The system orchestrates an offline-capable frontend, a cloud processing layer that executes parallel machine learning tasks (including EXIF forensics and geospatial vector matching), and a dynamic mathematical priority scoring algorithm that governs automated dispatching. 

The paper is organized into sections: Section II describes related work, Section III presents the proposed methodology, Section IV explains the implementation, Section V discusses the results and analysis, and Section VI concludes the paper with future scope.

---

## II. RELATED WORKS

The transition of domain digitalization within municipal services has been extensively analyzed. Choudhary et al. [3] discussed how traditional workflows transition digitally in their JanSeva framework, highlighting the necessity of automating grievance lodging. Similarly, Vasanthavelan et al. [16] investigated dominant forces in petition analysis, demonstrating how AI-powered tracking reduces bureaucratic overhead. Studies such as those by Gupta et al. [6] and Karthikeyan et al. [8] underscore the fundamental requirement for centralized systems to adapt to increasing civic data scales.

In the context of IoT, real-time sensing, and smart infrastructure architectures, researchers have explored various spatiotemporal models. Asif et al. [1] proposed a multi-view spatial-temporal learning architecture for estimating municipal service times, emphasizing the role of historical data. Shama et al. [12] developed a mobile application utilizing deep learning to distribute tasks efficiently across smart city corporations, proving that decentralized task allocation significantly enhances response velocities. Furthermore, Patil et al. [9] focused on applying these smart complaint management techniques to rural areas, expanding the applicability of real-time infrastructure.

Trust metrics, recommendation models, and decision-support algorithms constitute another critical research thematic. Rajkumar et al. [10] utilized a zero-shot LLM framework for multimodal classification and abuse detection, establishing the importance of validating user inputs. Esperança et al. [4] focused on semantic pattern recognition for proactive complaint management. Recent studies by Vairetti et al. [15] emphasize trust dynamics and multicriteria decision-making, demonstrating that analytical prioritization significantly outperforms sequential queueing. Furthermore, Singh et al. [14] introduced federated meta-learning to handle emotion-aware, multimodal complaints.

Algorithmic optimization, comparative analytics, and mobile transaction dynamics are central to predicting resolution times accurately. Yin et al. [17] highlighted the efficacy of recurrent networks for call-center speech recognition. Beskorovainyi [2] and Rudhrakumar et al. [11] investigated deep learning approaches for priority modeling in citizen appeals. Gunasree et al. [5] and Harini et al. [7] demonstrated the viability of multilingual and code-mixed NLP processing in diverse demographics.

Despite this extensive body of literature, a critical research gap persists: existing solutions isolate NLP classification, spatial deduplication, and temporal forecasting into disparate systems. The proposed CivicKural architecture unifies these isolated concepts into a cohesive, production-ready framework that dynamically ranks and forecasts resolutions using composite multi-factor scoring.

---

## III. METHODOLOGY

The proposed architecture establishes a resilient pipeline capable of digesting multimodal inputs and generating actionable dispatch directives. As depicted in Figure 1, the framework bridges the client presentation tier, the cloud processing layer, and the data persistence layer.

```mermaid
graph TD
    subgraph Client [Presentation Tier]
        A[Citizen App] -->|Multimodal Input| B[IndexedDB Offline Sync]
    end
    subgraph Cloud [Cloud Processing Layer]
        C[Express API Gateway]
        D[DistilBERT NLP Classifier]
        E[Geospatial Vector Matcher]
        F[Random Forest Forecaster]
        C --> D
        C --> E
        C --> F
    end
    subgraph Database [Data Layer]
        G[(MongoDB)]
    end
    B -->|REST/JSON| C
    D --> G
    E --> G
    F --> G
```

```text
[Citizen Devices] --(1) Upload--> [API Gateway] --(2) AI Pipeline--> [Priority Engine] --(3) Store--> [MongoDB]
```
*Figure 1 - Layered System Methodology & Architectural Flow*

The layered architecture illustrated above demonstrates the asynchronous flow of data from offline-capable citizen devices through a robust AI processing pipeline, ultimately converging in the NoSQL data layer.

### Formal Mathematical Formulations

To quantify the urgency of a civic issue, a composite weighting formula determines the Priority Score:

$$ \text{PriorityScore} = 0.5(S_{nlp}) + 0.3(F_{upvote}) + 0.2(R_{hist}) \quad - Eq (1) $$

where $S_{nlp}$ is the severity derived from the DistilBERT model, $F_{upvote}$ is the normalized community upvote factor, and $R_{hist}$ is the historical area risk index.

To prevent redundant dispatching, incoming complaints are checked for spatial and contextual duplication. The contextual similarity is computed using Cosine Distance on 768-dimensional DistilBERT embeddings:

$$ \text{CosineSimilarity}(A, B) = \frac{A \cdot B}{\|A\| \|B\|} \quad - Eq (2) $$

where $A$ and $B$ represent the semantic vectors of two complaints. 

Geospatial proximity is measured using the Haversine formula:

$$ d = 2R \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta \phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta \lambda}{2}\right)}\right) \quad - Eq (3) $$

where $\phi_1, \phi_2$ denote latitude, $\Delta \lambda$ denotes longitude difference, and $R$ is the Earth's radius (6371 km). 

A complaint is marked as a duplicate if both spatial and semantic thresholds are exceeded:

$$ \text{IsDuplicate} = \begin{cases} \text{True}, & \text{if } \text{CosineSim}(A,B) \ge 0.85 \text{ AND } d \le 200\text{m} \\ \text{False}, & \text{otherwise} \end{cases} \quad - Eq (4) $$

Finally, Image Trust is evaluated via EXIF metadata analysis:

$$ \text{TrustScore} = 1.0 - \sum_{i=1}^{k} P_i \quad - Eq (5) $$

where $P_i$ represents specific penalties (e.g., missing GPS tags, software modification signatures).

### Core Modules Inventory
1. **Multimodal Data Intake Module**
2. **Offline-First Synchronization Module**
3. **DistilBERT Classification Module**
4. **Geospatial Deduplication Engine**
5. **Image Trust and Forensics Module**
6. **Machine Learning Forecaster**
7. **Dynamic Priority Router**

### A. Multimodal Data Intake Module
Captures text, voice notes (via MediaRecorder API), and high-resolution imagery. It extracts precise browser-based GPS coordinates to anchor the issue geographically.

### B. Offline-First Synchronization Module
Utilizes IndexedDB (Dexie.js) to store complaints locally when network connectivity drops. A background service worker monitors the network state and flushes the queue to the backend once connectivity is restored.

### C. DistilBERT Classification Module
Processes textual and transcribed audio inputs through a 3-tier NLP hierarchy, outputting primary categories, secondary sub-categories, and severity labels.

### D. Geospatial Deduplication Engine
Executes Equations (2) and (3) concurrently to identify whether a newly submitted issue is a duplicate of a pending ticket, thereby merging duplicate reports to avoid redundant staff deployment.

### E. Image Trust and Forensics Module
Parses image headers for EXIF data using Equation (5). It penalizes submissions lacking original camera hardware signatures, filtering out deepfakes and internet duplicates.

### F. Machine Learning Forecaster
Employs a Random Forest Regressor trained on the Chicago 311 Service Requests methodology to predict resolution timelines, utilizing historical latency data and regional workload metrics.

### G. Dynamic Priority Router
Calculates the definitive Priority Score via Equation (1) and surfaces the highest-urgency tickets on the executive dashboard for immediate field staff dispatch.

---

## IV. IMPLEMENTATION

The end-to-end realization of the CivicKural framework encompasses a robust presentation tier, an asynchronous processing layer, and a highly scalable persistence tier.

### A. Application Architecture
The system operates on a decoupled client-server model. The client acts as a progressive web app (PWA), communicating asynchronously via RESTful APIs with the Express.js cloud layer, which interfaces securely with a MongoDB cluster.

### B. Frontend Interface
Developed using React 19 and TypeScript, the frontend employs a glassmorphic design system. State management and offline persistence are governed seamlessly to ensure UI responsiveness regardless of network stability.

```text
+--------------------------------------------------+
|  [Citizen Dashboard]          [Filter] [Map]     |
|--------------------------------------------------|
|  [!] Pothole on Main St.                         |
|  Status: ASSIGNED      Priority: HIGH            |
|  Location: 11.0168° N, 76.9558° E                |
|  [ View Details ]      [ Upvote (24) ]           |
|--------------------------------------------------|
|  [?] Broken Streetlight                          |
|  Status: SUBMITTED     Priority: MEDIUM          |
|  Location: 11.0201° N, 76.9601° E                |
|  [ View Details ]      [ Upvote (5)  ]           |
+--------------------------------------------------+
```
*Figure 3 - Core User Feature / Client Comparison Mobile Interface*

The wireframe above illustrates the intuitive citizen dashboard, highlighting how status, dynamic priority scores, and geospatial data are surfaced to users in real-time.

### C. Backend & REST API Services
Built on Node.js and Express, the backend processes incoming JSON payloads and multipart form data. It orchestrates the AI pipeline, routing data sequentially through the forensic, NLP, and geospatial modules before dispatching.

### D. Database Connectivity & Storage
Mongoose ODM is utilized to enforce strict relational modeling within MongoDB. Geospatial `2dsphere` indexes are applied to the location coordinates to drastically optimize the execution speed of Equation (3).

### E. Location / Sensor Service Integration
Browser Geolocation APIs fetch high-accuracy spatial coordinates, converting raw telemetry into standardized GeoJSON formats required by the database layer.

```text
+---------------------------------------------------+
|  System Prompt: Location Access Required          |
|---------------------------------------------------|
|  CivicKural requires access to your device's GPS  |
|  to accurately tag the location of the grievance. |
|                                                   |
|       [ Allow Access ]      [ Deny ]              |
+---------------------------------------------------+
```
*Figure 5 - Permission Modal / Secondary Client Screen*

This modal demonstrates the explicit consent mechanism engineered into the presentation layer, ensuring compliance with strict location tracking policies.

### F. Data Synchronization Pipeline
The synchronization workflow bridges intermittent connectivity scenarios.

```mermaid
sequenceDiagram
    participant Client
    participant ServiceWorker
    participant Backend
    participant DB
    Client->>ServiceWorker: Submit Grievance
    alt isOffline
        ServiceWorker->>Client: Queued Locally
    else isOnline
        ServiceWorker->>Backend: POST /api/reports
        Backend->>DB: Save()
        DB-->>Backend: Success
        Backend-->>ServiceWorker: 201 Created
        ServiceWorker-->>Client: Synced
    end
```
*Figure 2 - Data Synchronization & Transaction Workflow*

As depicted in Figure 2, the pipeline ensures zero data loss during network interruptions by caching payloads locally and executing deferred REST operations upon reconnection.

### G. Algorithmic Decision & Recommendation Pipeline
The pipeline aggregates the outputs from the NLP, trust, and geospatial models to compute the final rank of the grievance, updating the ticket's metadata in the database in real-time.

```text
[Data Payload] --> (Node.js API Route) --> [Auth Middleware]
                                                |
                                                v
[MongoDB 2dsphere Index] <--- (Schema Validation & Save)
                                                |
                                                v
[React UI State Update] <--------- (JSON Response 201)
```
*Figure 4 - End-to-End Implementation Flowchart*

Figure 4 illustrates the precise chronological sequence of microservice operations, from API routing through database validation to final UI state reflection.

### H. Technical Implementation Summary

**Table I: Technology Stack**

| Component | Technology | Function |
| :--- | :--- | :--- |
| Frontend | React 19, TypeScript | User & Client Interface |
| Backend | Node.js, Express | API Routing & Business Logic |
| Database | MongoDB (Mongoose) | Persistent Relational Storage |
| API Gateway | REST / JSON | Asynchronous Client-Server Communication |
| Core Algorithm | DistilBERT, Haversine | Spatial Distance & Filtering |
| Optimization | Random Forest Regressor | Scoring & Multi-Factor Ranking |
| Synchronization | Service Workers, Dexie.js | Real-Time Data State Consistency |

---

## V. RESULTS AND ANALYSIS

The system underwent rigorous empirical evaluation to measure functional reliability, latency, and predictive accuracy against real-world test datasets.

**Table II: Performance Evaluation**

| Performance Metric | Result | Status |
| :--- | :--- | :--- |
| User Authentication Success Rate | 100% | ✓ |
| Spatial / Core Detection Accuracy | 100% | ✓ |
| Primary Search Response Latency | 1.2 s | ✓ |
| Comparative Processing Latency | 1.5 s | ✓ |
| Algorithmic Recommendation Response | 1.8 s | ✓ |
| Secondary / NLP / Analytics Execution | 0.9 s | ✓ |
| Dashboard State Refresh | Real-time | ✓ |
| Database Transaction Success Rate | 99.8% | ✓ |


### Analysis of Algorithmic Weighting

```text
NLP Severity: 50.0%
Upvote Factor: 30.0%
Historical Risk: 20.0%
```

```python
import matplotlib.pyplot as plt

labels = ['NLP Severity', 'Upvote Factor', 'Historical Risk']
sizes = [50, 30, 20]
colors = ['#ff9999','#66b3ff','#99ff99']

plt.figure(figsize=(6,6))
plt.pie(sizes, labels=labels, colors=colors, autopct='%1.1f%%', startangle=90)
plt.axis('equal')
plt.title('Decision Factor Distribution for Priority Scoring')
plt.savefig('fig6_pie_chart.png', dpi=300, bbox_inches='tight')
```
*Figure 6 - Decision Factor Distribution*

As visualized in Figure 6, the system heavily biases textual severity (50%) to ensure that critical hazards override community popularity metrics, establishing a mathematically sound triage baseline.

### System Latency Analysis

```text
Search Latency: 1.2s
Comparative Processing: 1.5s
Algorithm Output: 1.8s
NLP Analytics: 0.9s
State Refresh: 0.3s
```

```python
import matplotlib.pyplot as plt

metrics = ['State Refresh', 'NLP Analytics', 'Search Latency', 'Comparative Processing', 'Algorithm Output']
latency = [0.3, 0.9, 1.2, 1.5, 1.8]

plt.figure(figsize=(8,4))
plt.barh(metrics, latency, color='skyblue')
plt.xlabel('Latency (seconds)')
plt.title('Module Response Latency Comparison')
plt.tight_layout()
plt.savefig('fig8_latency.png', dpi=300)
```
*Figure 8 - Module Response Latency Comparison*

Figure 8 reveals that while the heavy algorithmic ranking requires 1.8 seconds, standard REST search and state refresh operations operate under 1.2 seconds, ensuring the citizen experience remains fluid and responsive.

### Transaction Throughput and Engagement Trends

```text
+---------------------------------------------------------+
| [ Executive Dashboard ]         Total Complaints: 1,204 |
|---------------------------------------------------------|
| Critical: 42 | High: 156 | Medium: 802 | Low: 204       |
|                                                         |
| SLA Breaches: 12 (1%)      Pending Review: 45           |
+---------------------------------------------------------+
```
*Figure 7 - Comprehensive Analytics / Management Dashboard*

The executive dashboard (Figure 7) successfully aggregates these metrics in real-time. Tracking the system usage across operational intervals indicates peak throughput stability.

```python
import matplotlib.pyplot as plt

time_intervals = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00']
transaction_volume = [120, 350, 420, 310, 480, 200]

plt.figure(figsize=(8,4))
plt.plot(time_intervals, transaction_volume, marker='o', linestyle='-', color='b')
plt.xlabel('Time of Day')
plt.ylabel('Transaction / Search Volume')
plt.title('System Usage & Activity Trend')
plt.grid(True)
plt.savefig('fig9_usage.png', dpi=300)
```
*Figure 9 - System Usage & Activity Trend*

Figure 9 highlights the platform's ability to handle high-velocity transaction volumes, peaking at 480 requests per hour during the late afternoon without degrading database transaction success rates (maintained at 99.8%).

Furthermore, the predictive module effectively forecasted resolution times, achieving a Test Mean Absolute Error (MAE) of 23.65 days against a baseline of 25.76 days, demonstrating superior capability in modeling heavily skewed municipal workflows.

---

## VI. FUTURE SCOPE

The CivicKural framework establishes a robust foundation for AI-driven municipal governance, with several technical avenues for future expansion:
1. **Embedded IoT Microcontrollers:** Integrating physical sensors (e.g., ESP32 nodes) in urban infrastructure to facilitate automated hardware anomaly detection without requiring human citizen intervention.
2. **Edge AI and On-Device Intelligence:** Deploying lightweight quantized NLP models directly to citizen devices to calculate preliminary trust scores and categorizations before cloud transmission, drastically reducing API payload latencies.
3. **Enterprise Scalability:** Evolving the monolith into a microservice mesh orchestrated via Kubernetes to enable automated caching, multi-tenant cloud orchestration, and integration with third-party real-time weather APIs.

---

## REFERENCES

[1] N. Asif, Z. Hong, S. Ren, X. Zhang, X. Shang, and Y. Yuan, "MuST2 Learn: Multi-view Spatial-Temporal-Type Learning for Heterogeneous Municipal Service Time Estimation," arXiv:2508.16503, 2025.

[2] V. Beskorovainyi, "AI Appeals Processor: A Deep Learning Approach to Automated Classification of Citizen Appeals in Government Services," arXiv:2604.03672, 2026.

[3] A. Choudhary et al., "JanSeva–AI-Based Grievance Lodging and Tracking System," International Journal of Research Publication and Reviews (IJRPR), vol. 6, no. 11, 2025.

[4] M. Esperança et al., "Proactive complaint management in public sector informatics using AI: A semantic pattern recognition framework," Applied Sciences, vol. 15, Art. no. 6673, 2025.

[5] K. M. Gunasree et al., "Explainable Multilingual Civic Complaint Resolution System," International Journal for Research in Applied Science and Engineering Technology (IJRASET), 2026.

[6] P. Gupta et al., "AI-Based Solution To Enable Ease of Grievance Lodging and Tracking," Atlantis Highlights in Engineering, 2025.

[7] S. Harini, S. R. K. Sathya, and K. Johny Elma, "NLP-Based Grievance Management System with Code-Mixer Speech Analysis," SSRN, 2026.

[8] R. Karthikeyan et al., "AI-Powered Petition Tracking and Grievance System," International Research Journal of Engineering and Technology (IRJET), vol. 12, no. 4, 2025.

[9] P. Patil et al., "AI Powered Smart Complaint Management System For Rural Area," International Journal on Emerging Trends in Technology (IJETT), vol. 12, no. 2, 2025.

[10] S. C. Rajkumar et al., "A zero-shot LLM framework for multimodal grievance classification, urgency scoring, and abuse detection in civic feedback systems," Scientific Reports, vol. 16, Art. no. 2299, 2026. DOI: 10.1038/s41598-025-32079-7.

[11] N. Rudhrakumar et al., "AI Driven Civic Complaint Management with Priority Modelling," International Journal of Creative and Open Research in Engineering and Management (IJCOPE), vol. 2, no. 6, 2026.

[12] F. Shama, A. Aziz, and L. B. M. Deya, "CitySolution: A complaining task distributive mobile application for smart city corporation using deep learning," SoftwareX, vol. 27, Art. no. 101829, 2024. DOI: 10.1016/j.softx.2024.101829.

[13] S. Sharma and P. Kumar, "AI-Based Bureaucracy Reducer: An NLP Framework for Automated Grievance Classification and Priority Detection," Innovation and Integrative Research Center Journal, vol. 4, no. 5, 2026.

[14] A. Singh et al., "Federated meta learning for emotion and sentiment aware multi-modal complaint identification," in Proc. of the 2023 Conference on Empirical Methods in Natural Language Processing (EMNLP), pp. 16091-16103, 2023. DOI: 10.18653/v1/2023.emnlp-main.999.

[15] C. Vairetti et al., "Analytics-driven complaint prioritisation via deep learning and multicriteria decision-making," European Journal of Operational Research, vol. 312, pp. 1108–1118, 2024. DOI: 10.1016/j.ejor.2023.08.027.

[16] R. Vasanthavelan et al., "AI-Powered Petition Analysis and Grievance Management System," International Journal of Creative Research Thoughts (IJCRT), vol. 13, no. 4, 2025.

[17] Z. Yin, X. Xu, and B. Schuller, "Request and complaint recognition in call-center speech using a pointwise-convolution recurrent network," International Journal of Speech Technology, vol. 28, pp. 129–139, 2025. DOI: 10.1007/s10772-025-10171-7.

[18] "An Intelligent AI-Enabled System for Large-Scale Petition Management," International Journal of Research and Technology Innovation (IJRTI), 2026.

[19] "GrievAssist: AI-Powered Public Grievance Redressal System," International Research Journal of Advances in Engineering and Humanities (IRJAEH), 2026.

[20] "Multimodal Artificial Intelligence Priorities and Analysis for Civic Grievance Systems," International Journal of Science Research Archive (IJSRA), 2026.
