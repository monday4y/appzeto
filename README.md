Markdown
# 🏢 Appzeto Booking Engine Core (Backend REST API)

[cite_start]This repository contains the complete production-grade implementation for **Question 2 (Backend Developer)** of the Appzeto Machine Test. [cite_start]It is a high-performance REST API built using **Node.js, Express, and MongoDB (Mongoose)** for managing office meeting room reservations[cite: 2, 3].

[cite_start]The system is optimized for absolute thread-safety when handling concurrent client actions across multiple browser windows, easily verified via Postman or Thunder Client[cite: 4].


```text
├── config/
│   └── db.js              # Database connection & automated floor asset seeding
├── middleware/
│   └── auth.js            # JWT Token validation guard
├── models/
│   ├── User.js            # User Schema (Bcrypt hashes & role flags)
│   ├── room.js            # Room Schema (Fixed layout thresholds)
│   └── booking.js         # Booking Schema (Compound unique concurrency control indices)
├── controllers/
│   ├── authController.js  # Registration & stateless session logic
│   └── bookingController.js # Core business logic engine (Waitlists, credits, & validation)
├── routes/
│   ├── authRoutes.js      # Auth endpoint route maps
│   └── bookingRoutes.js   # Booking constraint route definitions
├── .env                   # Local configuration variables
└── server.js              # Central entry shell orchestration script
💻 Complete Terminal Commands Guide
Follow these terminal commands sequentially inside the project terminal workspace to set up, run, and sync your repository.

1. Project Package Initialization
Bash
npm init -y
2. Dependency Installation Command
Bash
npm install express mongoose dotenv jsonwebtoken bcryptjs cors
npm install --save-dev nodemon
3. Execution Launch Commands
Add the running scripts inside your local package.json file:

JSON
"scripts": {
  "start": "node server.js",
  "dev": "nodemon server.js"
}
Launch your background engine with hot-reloading active:

Bash
npm run dev```
