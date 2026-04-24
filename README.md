# 🛡️ AuthShield

AuthShield is an **AI-powered OAuth Supply Chain Security platform** that helps organizations detect, visualize, and simulate security risks created by connected third-party AI tools, SaaS integrations, and excessive OAuth permissions.

It demonstrates how one compromised tool can propagate access across multiple connected systems.

---

## 🚀 Features

### 📊 Risk Dashboard
- Organization risk score
- Connected tools overview
- Critical risk tools count
- Active alerts monitoring

### 🌐 Security Graph
- Interactive graph of tools and systems
- OAuth connection mapping
- Risk-based node classification

### ⚠️ Breach Simulator
- Simulate compromise of a selected tool
- Show propagation path
- Calculate blast radius
- Estimate time to compromise
- Recommend remediation actions

### 🚨 Alerts Center
- Security alerts feed
- Severity filtering

### 🔐 Tool Management
- Connected AI tools inventory
- Risk scoring
- Permission visibility
- Revoke access controls

---

## 🛠️ Tech Stack

### 🎨 Frontend
- React.js
- JavaScript
- HTML5
- CSS3

### ⚙️ Backend
- FastAPI
- Python

### 🧠 Core Logic
- BFS Graph Traversal
- Risk Scoring Engine
- OAuth Attack Path Simulation

---

## 📁 Project Structure

AuthShield/  
├── frontend_demo/  
├── backend_demo/  
└── README.md  

---

## ▶️ Run Locally

### 1️⃣ Clone Repository

git clone https://github.com/Bhoomika-bg/AuthShield.git

cd AuthShield

### 2️⃣ Run Backend

cd backend_demo

pip install -r requirements.txt

uvicorn main:app --reload

🔗 Backend URL:  
http://localhost:8000

📄 API Docs:  
http://localhost:8000/docs

### 3️⃣ Run Frontend

Open new terminal:

cd frontend_demo

npm install

npm start

💻 Frontend URL:  
http://localhost:3000

---

## 🧩 Use Case

Modern organizations connect tools such as:

- GitHub Copilot
- ChatGPT Plugins
- Slack AI
- Notion AI
- Google Workspace Apps
- Vercel AI

If one tool is compromised, attackers may laterally move through OAuth permissions and interconnected systems.

AuthShield helps visualize and simulate that risk.

---

## 🎯 Why This Project Matters

Traditional security tools focus on endpoints and networks.

AuthShield focuses on modern attack surfaces:

- OAuth abuse
- SaaS sprawl
- AI tool integrations
- Third-party supply chain compromise
- Excessive permissions

---

## 🔮 Future Improvements

- Real OAuth provider integrations
- Live alerts engine
- SIEM integrations
- Role-based access control
- ML anomaly detection
- Cloud deployment

---

## 👤 Author

Bhoomika BG
