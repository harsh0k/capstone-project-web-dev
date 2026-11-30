# FitQueue — Gym & Personal Trainer Session Queue System (with Live Token Tracking & Coaching Chat)

A full-stack, real-time gym personal training booking, live floor token tracking, PDF workout plan export, and Socket.IO coaching chat platform built with Node.js, Express, MySQL, JWT Authentication, and Socket.IO.

---

## A. Problem Statement

### The Problem
In busy fitness centers and gyms, members booking personal training sessions or specialized equipment zones face unpredictable wait times because session queues are tracked manually at the front desk. Members warming up on the floor—or heading to the gym—have no live visibility into which token is currently training, nor can they message their trainer or front desk directly if running late.

### Target Users & Real-World Use Case
- **Target Users:** Gym Front Desk (Admin), Personal Trainers, and Gym Members.
- **Real-World Use Case:** A gym member logs in, selects a personal trainer, specifies their fitness goal, and receives an instant sequential token number with live wait-time estimation. On the Live Gym Floor Token Board (`Now Training: Token #4`), the member tracks queue movement in real time via WebSockets, chats directly with the trainer or front desk in a token-scoped chat room, and downloads their customized PDF workout & diet plan once the session completes.

---

## B. Key Features Implemented
- **JWT Authentication & 3-Role RBAC:** Separate portals for **Admin (Front Desk)**, **Trainer**, and **Member** using `bcryptjs` and `jsonwebtoken`.
- **Automated Sequential Token Generation & Wait Estimator:** Assigns per-trainer, per-day token numbers (`#1, #2, #3...`) and calculates live queue position and estimated wait time.
- **Real-Time Live Floor Token Board (`Socket.IO`):** Broadcasts `queueUpdate` events with an audio notification chime whenever a trainer calls the next member or completes a session.
- **Token-Scoped Live Coaching Chat (`Socket.IO` Rooms):** Enables real-time two-way messaging between Member and Trainer/Front Desk Admin (`session-<id>` rooms) with persistent MySQL message history.
- **Customized Workout & Diet Plan PDF Export (`PDFKit`):** Trainers record workout routines that members and staff can download as formatted FitQueue Performance Gym PDF sheets.
- **Front Desk Analytics & Queue Control:** Admin staff can onboard trainers, track daily member/revenue KPIs, and manage or cancel tokens in real time.

---

## C. How to Run the Application

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Setup MySQL Database:**
   Import `database/schema.sql` in MySQL Workbench or CLI to create `gym_queue_db` and its tables (`users`, `trainers`, `sessions`, `messages`).

3. **Configure Environment Variables:**
   Copy `.env.example` to `.env` and update your MySQL credentials and `JWT_SECRET`:
   ```env
   PORT=5000
   DB_HOST=127.0.0.1
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=gym_queue_db
   DB_PORT=3306
   JWT_SECRET=your_jwt_secret_key
   JWT_EXPIRES_IN=24h
   ```

4. **Start the Server:**
   ```bash
   npm start
   ```
   Open `http://localhost:5000` in your browser.
