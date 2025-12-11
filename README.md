`   2# Crime Record Management — Frontend (Demo)

This is a simple frontend for the Crime Record Management System. It's a static demo meant to be integrated with a Java backend later.

Files added:

- `index.html` — Landing page with links to login and the crime info module.
- `login.html` — Simple login form (demo accepts any username/password). On success sets a `crm_loggedIn` flag in `localStorage` and redirects to `crime.html`.
- `crime.html` — Crime information module with fields: date, time, location, description. Submissions are stored in `localStorage` under the key `crm_crimes` and displayed in the right column.
- `css/style.css` — Small custom styles. Bootstrap is included via CDN for responsiveness.
- `js/app.js` — Client-side logic for login, logout, saving and rendering crimes.

How to run locally:

1. Open `frontend/login.html` or `frontend/index.html` in your browser. For best results serve the folder with a simple static server (recommended):

```powershell
# from "C:\Users\Gobika\New folder\frontend"
python -m http.server 8000
# then open http://localhost:8000/login.html
```


Integration notes (Java backend):

- The frontend will now attempt to sync crimes with a backend at `http://localhost:8080/api` by default. You can change the base URL in `js/app.js` (the `API_BASE` constant).
- Implement the following endpoints in your Java backend to fully integrate (examples are REST-style):

- GET /api/crimes
  - Response: JSON array of crime objects.

- GET /api/crimes/:id
  - Response: JSON single crime object.

- POST /api/crimes
  - Request JSON body (example):

```json
{
  # Crime Record Management — Frontend (Demo)

  This is a simple static frontend for your Crime Record Management System. It's intended as a demo UI you can run locally and later connect to a Java backend.

  Files

  - `index.html` — Landing page with links to Login and Crime Info.
  - `login.html` — Demo login (accepts any username/password and sets a local auth flag).
  - `crime.html` — Crime information module. Includes date, 12-hour time picker (AM/PM), location, description, and victim details. Supports add/edit/delete.
  - `css/style.css` — Styles (Bootstrap via CDN + custom gradients and glass cards).
  - `js/app.js` — Frontend logic: inline validation, time picker integration, CRUD operations, optimistic backend persistence with localStorage fallback.

  How to run locally

  1. Open PowerShell and start a simple static server from the `frontend` folder (Python required):

  ```powershell
  Set-Location 'C:\Users\Gobika\New folder\frontend'
  python -m http.server 8000
  # Open http://localhost:8000/login.html in your browser
  ```

  If you use VS Code, the Live Server extension is also a convenient option.

  What changed / UX features

  - 12-hour time picker: `flatpickr` is included via CDN for the crime time input (shows AM/PM). If offline, the input still works as a plain text fallback.
  - Inline validation: required fields now show inline error messages rather than browser alerts.
  - Edit / Delete: each record has Edit and Delete buttons; Edit loads data into the form for changes.
  - Backend persistence with local fallback: the frontend will attempt to persist to `http://localhost:8080/api/crimes`. If the backend is unavailable the UI falls back to `localStorage` (key `crm_crimes`) so you can work offline and test the UI.

  Backend API contract (suggested)

  The frontend expects the following REST endpoints (adjust base URL in `js/app.js` via `API_BASE`):

  - GET /api/crimes
    - Response: JSON array of crime objects.
  - GET /api/crimes/{id}
    - Response: JSON single crime object.
  - POST /api/crimes
    - Request JSON example:

  ```json
  {
    "date": "2025-10-26",
    "time": "08:30 PM",
    "location": "123 Main St, City",
    "description": "Description text",
    "victim": { "name": "John Doe", "age": 34, "gender": "Male", "contact": "555-1234" },
    "reportedBy": "username"
  }
  ```

    - Response: created object (recommended to include server-assigned `id`).
  - PUT /api/crimes/{id}
    - Request: updated crime JSON body (same shape as POST). Response: updated object.
  - DELETE /api/crimes/{id}
    - Response: 204 on success.

  If you'd like, I can also create a small Spring Boot controller stub that implements these endpoints (in-memory or H2) so you can test the end-to-end flow immediately.

  Next steps I can help with

  - Choose a color theme or tweak the UI further (buttons, icons, layout).
  - Replace the flatpickr CDN with a local include or package manager setup if you prefer.
  - Add server-side examples for Java (Spring Boot controller, DTOs, and persistence).
