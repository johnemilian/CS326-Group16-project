<!-- README.md -->

# Project Info

This project is a website that would run on tablets inside the [Cape Abilities Farm](https://www.capeabilitiesfarm.org/who-we-are)'s greenhouses. It allows for employees and managers to see which seeds need to be planted and log when they have been planted.

### Setup

1. Verify prerequisites

   Setup assumptions include having [Node.js](https://nodejs.org/en) and [NPM](https://www.npmjs.com/) installed.

1. Clone the repository:

   ```bash
   git clone https://github.com/johnemilian/CS326-Group16-project [path]
   ```

1. Navigate into the top level of the project directory:

   ```bash
   cd [path]
   ```

1. Install Node.js dependencies:

   ```bash
   npm install
   ```

1. Generate the stylesheet:

   ```bash
   npm run build:css
   ```

1. Set up environment variables:

   Create your `.env` file from the template:

   ```bash
   cp .env.example .env
   ```

   Then open `.env` and set both variables. The server refuses to start if either one is missing.

   | Variable         | What it is                                                                                                                                                                                                |
   | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `MONGODB_URI`    | The MongoDB connection string. UMass CS326: only change `group16` to name your own database. Otherwise, other variables might also need to change depending on configuration (see link below).            |
   | `SESSION_SECRET` | The secret that signs the login session cookie. Use a long (32+ bytes) random string, generated with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` or `openssl rand -hex 32` |

   `.env` is git-ignored. Never commit it.

1. Start the database:

   Start or otherwise make available a MongoDB instance, and set `MONGODB_URI` in `.env` to its connection string.
   - **UMass COMPSCI 326 gantry development environment**: this is done by starting MongoDB with

     ```bash
     dc-up mongo
     ```

   - **Otherwise**: see the [MongoDB configuration documentation](https://www.mongodb.com/docs/manual/administration/self-managed-configuration-and-maintenance/) for assistance

     On Linux, for example, it will be something like:

     ```bash
     systemctl start mongod
     ```

1. Create admin account:

   To create a seed account with username `admin` and password `tomatoes`:

   ```bash
   npm seed
   ```

1. Start the server:

   ```bash
   npm start
   ```

   The server will open locally on <http://localhost:3000/>.

   To stop the server run <kbd>Ctrl</kbd>+<kbd>C</kbd> (^C) in the terminal.

### Development

#### Tailwind CSS

[Tailwind](https://tailwindcss.com/) and [TailwindCSS CLI](https://tailwindcss.com/docs/installation/tailwind-cli) are used in this project.

To update the style sheet (`/public/output.css`) after any changes are made, run:

```bash
 npm run build:css
```

For an introduction, start with some of the pages from the Core Concepts section of the docs, such as:

- https://tailwindcss.com/docs/styling-with-utility-classes
- https://tailwindcss.com/docs/functions-and-directives
- https://tailwindcss.com/docs/detecting-classes-in-source-files
- https://tailwindcss.com/docs/adding-custom-styles

#### Jest Unit Testing

[Jest](https://jestjs.io/) is used for unit testing. See the [docs](https://jestjs.io/docs/getting-started#running-from-command-line) for an introduction.

Right now most of the tests check only the service layer. They can be found in the `/__tests__` folder.

To run the full suite:

```bash
npm test
```

# Features

### Health Route

`GET /health` answers with a small JSON status object, so you can check the app is alive without logging in:

```json
{ "status": "ok", "db": "connected", "uptime": 42 }
```

- `status` - `"ok"` when the app and database are both up, `"error"` otherwise
- `db` - the MongoDB connection state: `connected`, `connecting`, `disconnecting` or `disconnected`
- `uptime` - seconds since the server started

It returns `200` when the database is connected and `503` when it is not. The route runs before the session middleware, so checking it never creates a session.

### Authentication

Users sign up at `GET /signup` and log in at `GET /login`. Both pages are plain forms that post to the same path and redirect to `/tasks` on success. Logging out is a `POST /logout` from the button in the header.

- **Passwords** are hashed with [bcrypt](https://www.npmjs.com/package/bcrypt) (12 salt rounds) before they are saved. Only the hash (`passwordHash`) is stored, never the password itself.
- **Sessions** use [express-session](https://www.npmjs.com/package/express-session) with [connect-mongo](https://www.npmjs.com/package/connect-mongo), so sessions are stored in the `sessions` collection in MongoDB and survive a server restart. The browser only holds a signed `sid` cookie (`HttpOnly`, `SameSite=Lax`, and `Secure` when `NODE_ENV=production`). The session id is regenerated on every login.
- **Remember me** on the login form keeps the cookie for 30 days. Without it, the cookie is deleted when the browser closes.

Each user has these fields:

- Username - `text`, required, unique (case-insensitive)
- Email - `text`, optional, unique
- Password hash - `text`
- Role - one of `farmer`, `manager`, `admin`

### Roles and making an admin

Every account created through the signup form is a `farmer`. The signup form has no role field, and the server ignores a `role` value even if someone adds one to the request.

The only way to give someone the `manager` or `admin` role is the `set-role` script, run from the terminal by someone with access to the database:

1. The person signs up normally through `/signup`.
1. Run the script with their username and the new role:

   ```bash
   npm run set-role -- <username> admin
   ```

   For example, `npm run set-role -- ryan admin` prints `ryan is now admin.` Use `manager` or `farmer` in place of `admin` to set those roles.

The script uses `MONGODB_URI` from `.env`. The new role takes effect on the user's next request, without logging out, because the role is read from the database on every request rather than stored in the cookie.

### Task List

The list runs at `GET /tasks` (mostly view-only task cards) and `GET /tasks/manage`, and acts as a to-do list for various tasks on the farm.

Each task has the following information:

- Title - `text` (required)
- Description - `text`
- Deadline - `date`
- Assigner - `text`
- Assignee - `text`
- Station - `text`
- Prerequisites - `text`
- Current Status - `text`
- Priority Marker - `boolean`
- Completed Marker - `boolean`

Additionally, on the backend each task has an ID field.

New tasks are **created** at `POST /tasks`. When a user clicks the 'Add Task' button, HTMX sends the form fields to this endpoint, and the server answers with the new task's HTML, which is added to the bottom of the task list without reloading the page. The endpoint also still accepts a JSON request of the following form, and answers with the created task as JSON.

```json
{
  "title": "text",
  // [...]
  "deadline": "date"
}
```

_Note: Priority is not sent via JSON, it starts as false and is toggled in the database based on requests to the priority endpoint._

Existing tasks are **updated** at `PUT /tasks/:id`. A request to this endpoint is made after a user clicks the 'Save' button on the edit form in a specific task. It sends a JSON structured request to the endpoint matching the ID of the entry of the same form as the POST request, and the created task is immediately updated on their task list.

Existing tasks are **deleted** at `DELETE /tasks/:id`. Clicking the 'Delete' button on a specific task first shows an inline confirmation on that card ("Yes, delete" / "No, keep"). A request to this endpoint is made only after the user chooses "Yes, delete". It sends a request to the endpoint matching the ID of the deleted entry., and the deleted task is immediately removed on their task list.

Existing tasks have their priority toggled at `PATCH /tasks/:id/priority`. A request to this endpoint is made after a user clicks the 'Priority' button on a specific task. It sends a request to the endpoint matching the ID of the toggled entry, and the task is immediately toggled on their task list.

# Design Decisions

### MongoDB vs JSON File

We decided to use MongoDB for our database instead of a JSON file. This was primarily for the benefit that it eliminates the possibility of race conditions occurring in a deployed application when multiple requests arrive simultaneously. The alternative option was a JSON file, similar to the one used early in the example project. This would have worked equivalently during the development stage, since only one request would have arrived at one time, but is much less practical in a real implementation. Despite this being easier and more intuitive to work with since the data is more exposed, we decided against it for the benefit of future proofing. Having all of our data in a database that remains the same through the duration of development instead of deciding to switch later requires much less work.

\- Sam Wolke (Sprint 2)

### Tailwind CSS vs no framework

We decided to use Tailwind for the project, instead of plain CSS. Not just because it was a requirement for this sprint, but also because it will genuinely be useful. Tailwind's utility-first design makes it a good fit for small or nascent project. Not using a CSS Framework is a legitimate option. We are forgoing the this simplicity in favor of the scalability of the Tailwind framework. What it costs: a little bit of a learning curve, repetitive build steps, extra dev dependencies, and potentially more difficult troubleshooting. Choosing plain CSS would have cost more upkeep with the task card displays, resulting in possibly inconsistency but also having to switch back and forth between files. This version is better because we can see in the markup exactly what the styles are, and we can easily edit utilities, for example when we have to update the buttons for size and contrast for our accessibility update. We can just edit the .ejs file in place right at the element we need to style.

\- John Emilian

### Converting Add task to HTMX instead of Delete

We decided to convert the Add task feature to HTMX instead of Delete. Before this, new tasks were built by JavaScript in the browser, which didn't have the Tailwind classes, so they showed up unstyled until you reloaded the page. With HTMX, the server sends back the task card from the same template as the rest of the list, so new tasks always look right. The alternative was converting Delete, which would also have been a simple change since the server just removes the task and htmx removes it from the page. But the unstyled task bug would still be there, and fixing it would mean copying all the Tailwind classes into the JavaScript, so the same card would be written in two places and have to be kept in sync. Though we give up converting Delete for now, we decided it was better to convert the feature that also fixes a visible bug.

\- Ryan Trinh

### Making extra task fields optional

We decided to make only the task title required in tasksService.js, while keeping the station, assigner, assignee, deadline, and prerequisites fields optional using required: false in tasksRepository.js. One of the main benefits of this is that it allows users to create a task immediately with just a title when other details aren't known yet. The alternative option was making every new field mandatory. While that would ensure all tasks have every detail filled out, it would trigger a 400 error if a task didn't have a deadline or prerequisites yet, forcing users to submit fake data just to get past validation. Though we give up having complete records for every single task right away, we decided it was better to avoid blocking users when certain details are missing.

\- Ryan Trinh

### Mocking the repository for tests instead of using real data

We decided that it would be best for our test suite to mock the repository layer of the application. The alternative was testing using actual database data, which would have the benefit of guaranteeing that it would function as desired when deployed. When mocking the repository layer, if done incorrectly, we run the risk of our tests being inaccurate. However, this would not be worth its downsides, since it would have required that we ensure that stray testing data does not make its way into the database and database entries that we needed did not run into the chance of being harmed. Additionally, not using the actual database results in the test suite running significantly faster since a database connection does not need to be established.

\- Sam Wolke (Sprint 3)

### Accessibility related focus changes

We decided that when a task was deleted, and subsequently its listing and delete button were removed, that the users focus should land on the delete button of the previous task. In the case where the task is the first element in the list, the focus will instead land on the delete button of the next task. Finally, if there is no tasks remaining, the focus will return to the first field in the input form. The alternative to this fallback order was to always make the focus land on a specific element that persisted, like the first text field of the input form, which would make the outcome always known to the user. However, we decided against this because focus landing close to where it left makes navigation more natural and easier if multiple tasks needed to be deleted.

\- Sam Wolke (Sprint 4)

### Storing login sessions in MongoDB instead of tokens

We decided to save login sessions in MongoDB instead of using tokens. With sessions, the cookie only holds an id, and the server looks up the user in the database on every request. The alternative was a token like a JWT, which stores the user's id and role inside the cookie itself. Tokens are common in tutorials and would have saved a database lookup on each request. However, sessions work better for our app because roles are changed with `npm run set-role`, and since the role is read from the database each time, the new role works right away. Logging out also deletes the session, which matters because the greenhouse tablets are shared by many workers. With a token, the old role would stay in the token until it expired, so someone whose role was taken away could still edit other people's tasks. Logging out would also only delete the cookie, so a copied token would keep working. Fixing this would have meant keeping a list of blocked tokens in the database, which is the same lookup we were trying to avoid.

\- Ryan Trinh (Sprint 4)

### Keeping GET /tasks anonymously viewable

One design decision was allowing anonymous users to view task cards (whereas task changing actions require authentication). One alternative would have been to have required login for the viewTasks page. I am going to list a cost but a negative cost, as in, what the alternative would have gained us. The "negative cost" or benefit of the alternative would have been simplicity; now a non-logged-in user tries to press Completed and it silently returns a 401 without an alert to the user. But our shipped version is better because it allows for a more flexible display of information, allowing for farm workers to access the information they need even if they've forgotten their login info, and the managers can later decide whether to display all tasks cards or not without login. With people with disabilities as some of the users, having the least amount of barriers to access to app data is a good default.

\- John (Sprint 4)

# System Diagram

![Group 16: Farm Task Tracker: system diagram](private/diagram.png)

# Sprint 3 Changes

See above section **Unit tests** in addition to the following:

### MongoDB

Our database was updated to MongoDB in Sprint 2. The repository layer (`/repositories/tasksRepository.js`) fully interfaces with the database. All five task routes eventually interact with one of the database methods:

- `GET /tasks` - pulls a list of all tasks (`getAll()`)
- `POST /tasks` - creates a new task (`create(data)`)
- `PUT /tasks/:id` - updates an existing task (`updateById(id, data)`)
- `DELETE /tasks/:id` - removes an existing task (`removeById(id)`)
- `PATCH /tasks/:id/priority` - toggles priority on an existing task (`updateById(id, data)`)

### HTMX

The interaction that was converted to HTMX was the task submission form, which reaches the `POST /tasks` endpoint. This change is not noticeable to a user, but can be seen in `views/tasks.ejs` and `views/partials/task.ejs`.

### Visuals

The app received a visual overhaul using tailwind. This primarily altered the appearance of the Farm Tasks page.

**Before:**

![Image Showing Before](private/sprint_3_before.png)

**After:**

![Image Showing After](private/sprint_3_after.png)

# Sprint 4 Changes

See above sections **Health Route**, **Authentication**, and **Roles and making an admin** in addition to the following:

### Authorization

The rule: **only the person who created a task, a manager, or an admin can edit or delete it.** Anyone else gets `403 Forbidden` and the task does not change.

- Anyone can view the task lists at `/tasks` and `/tasks/manage`, even when logged out.
- Adding, editing, deleting, or toggling a task needs a login (`requireLogin` in `routes/tasks.js`). Logged out, these return `401`.
- The owner of a new task is the logged-in user from the session. It is never read from the form or the request body.
- Toggling priority is only for managers and admins.
- Any logged-in user can mark a task Completed.
- The owner and role checks are in `services/tasksService.js`, and the test "ordinary non-owner is rejected with 403" in `__tests__/tasksService.test.js` checks the rule (`npm test`, no database needed).

To test the rule with two accounts:

1. Sign up as user A at `/signup`, go to `/tasks/manage`, and add a task.
1. Log out, sign up as user B, and go to `/tasks/manage`. B sees no Edit or Delete buttons on A's task.
1. Still as B, try to change A's task directly. In the browser console on `/tasks/manage`, run the line below with the id of A's task (Inspect the task card and copy its `data-id`). Expect `403`, and after a reload the task is unchanged. Do the same with `method: "DELETE"` and expect `403`.

   ```js
   fetch("/tasks/<A's task id>", {
     method: "PUT",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ title: "changed by B" }),
   }).then((r) => console.log(r.status));
   ```

1. Make B an admin with `npm run set-role -- <B's username> admin`, then run the same `PUT` again. It now returns `200` and the title changes.
1. Log out and run it again. Expect `401`.

### Accessibility Changes

The accessibility audit found the following problems:

- Contrast too low on cancel button in edit form
- Contrast too low on priority button
- Button borders frequently too thin
- Contrast too low on box outlines
- Task list boxes identical to form input boxes
- Farm tasks title text too small
- Focus vanishes on edit button interaction
- Focus vanishes on delete button interaction
- Edit form description has no accessible name
- Priority state is only shown visually
- Focus border around buttons is difficult to see
- Only the Title field on the Manage Tasks form had a working label (Sprint 4 fixes)
- Edit form fields had no real labels (Sprint 4 fixes)
- Focus dropped to the top of the page after pressing Add task or the Completed button (Sprint 4 fixes)

As a result, the following changes were made:

- Darken cancel button in edit form
- Darken priority button
- Increase border width on priority button, edit button, and delete button
- Darken border of task list
- Bolded farm tasks title
- Fix focus loss on edit button and delete button
- Adjust focus to intuitive element when all tasks are deleted
- Add aria-pressed to priority button
- Add aria-label to description field in edit form
- Add labels to the fields in the input form
- Increase focus border size on buttons
- Give every Manage Tasks input the `id` its label points at (Sprint 4 fixes)
- Add a real `<label>` to every edit form field (Sprint 4 fixes)
- Keep focus on the button after Add task and after the Completed button, using `public/focus.js` (Sprint 4 fixes)

Accessibility fixes can be verified using an accessibility checker tool. Right click the window and choose `Inspect`, then click on the `Accessibility` tab, and finally select the issue to be checked in the 'Check for issues' dropdown.

To check the Sprint 4 fixes:

- Labels: on `/tasks/manage`, click the word "Station" (or any other label) above a field. The cursor should jump into that field. For the edit form, open Edit on a task, Inspect a field, and check that the Accessibility tab shows its name from the label.
- Focus after Add task: fill in a title, Tab to Add task, and press Enter. After the task is added, the focus ring should still be on the Add task button.
- Focus after Completed: logged in, on `/tasks`, Tab to a task's Completed button and press Enter. The focus ring should stay on that button.

###

# Team

### Team Members

| Name         | GitHub Username                               |
| ------------ | --------------------------------------------- |
| Sam Wolke    | [Ilyiux](https://github.com/Ilyiux)           |
| John Emilian | [johnemilian](https://github.com/johnemilian) |
| Ryan Trinh   | [NguyenAnh28](https://github.com/NguyenAnh28) |

### Working Agreement

- How communication will work: Group members are fine with communicating virtually, in person, or through text messages. Decisions on how to communicate will be made based on the importance of the task.
- Approving a pull request: A pull request from a member can be approved and merged by 1 other member of the group.
- Resolving disagreements: Group members agreed to take votes where the majority vote wins. If all 3 have different opinions, a debate/brainstorming session will be held to resolve the matter.

### Project Domain

The [Cape Abilities Farm](https://www.capeabilitiesfarm.org/who-we-are) creates employment opportunities for people with disabilities. The Farm wants to employ tablets in each of their six greenhouses that can serve as communication portals for task updates, alerts, and/or employee training. Specifically, group employment participants plant lettuce seeds on a weekly basis. An app where any individual member of the group could select which varieties of lettuce were planted would be helpful to both the lead grower and the employment group, giving more agency to participants, especially those to whom communication can be a barrier.
