// client-side script public/app.js

// Adding a task is handled by htmx (see the hx-* attributes on #task-form in
// views/tasks.ejs). This file handles edit, delete and priority.
const list = document.querySelector("#tasks");

// Every request gives up after five seconds instead of waiting forever.
const timedFetch = (url, options = {}) => fetch(url, { ...options, signal: AbortSignal.timeout(5000) });

// Send a request and return the JSON the server answered with. Anything
// that goes wrong (no answer within five seconds, no connection, an error
// status, a body that is not JSON) throws one Error whose message can go
// straight to the person using the page.
const fetchJSON = async (url, options) => {
  let response;
  try {
    response = await timedFetch(url, options);
  } catch (error) {
    throw new Error(
      error.name === "TimeoutError" ? "The server did not answer within five seconds." : "Could not reach the server.",
    );
  }

  let body = {};
  try {
    body = await response.json();
  } catch {
    // An empty body, or an error page in HTML: the status still says enough.
  }

  if (!response.ok) {
    throw new Error(body.error || `The server answered ${response.status}.`);
  }
  return body;
};

// Fill an entry's display: a bold title, then the body. textContent, never
// innerHTML: titles and bodies are user input, and innerHTML would run them as
// markup if someone typed a <script> or <img> tag.
const detailFields = [
  ["station", "Station"],
  ["status", "Status"],
  ["assigner", "Assigner"],
  ["assignee", "Assignee"],
  ["deadline", "Deadline"],
  ["prerequisites", "Prerequisites"],
];

const fillDisplay = (display, task) => {
  const title = document.createElement("strong");
  title.textContent = `${task.title}:`;
  display.replaceChildren(title, ` ${task.description ?? ""}`);

  const details = detailFields.filter(([field]) => task[field]).map(([field, label]) => `${label}: ${task[field]}`);
  if (details.length) {
    const small = document.createElement("small");
    small.className = "task-details";
    small.textContent = details.join(" · ");
    display.append(small);
  }
};

const setData = (item, task) => {
  for (const field of ["title", "description", ...detailFields.map(([field]) => field)]) {
    item.dataset[field] = task[field] ?? "";
  }
};

const makeButton = (className, label) => {
  const button = document.createElement("button");
  button.className = className;
  button.type = "button";
  button.textContent = label;
  return button;
};

// Setting .value, not a value="..." attribute in a string, so a quote in the
// title cannot end the attribute early.
const makeInput = (name, value, label, type = "text") => {
  const input = document.createElement("input");
  input.type = type;
  input.name = name;
  input.value = value;
  input.placeholder = label;
  input.setAttribute("id", `edit${label}`);
  input.setAttribute("aria-label", label);
  return input;
};

const makeTextarea = (name, value, label) => {
  const textarea = document.createElement("textarea");
  textarea.name = name;
  textarea.value = value;
  textarea.setAttribute("id", `edit${label}`);
  textarea.setAttribute("aria-label", name);
  return textarea;
};

const makeLabel = (label) => {
  const labelElement = document.createElement("label");
  labelElement.textContent = label;
  labelElement.setAttribute("class", "sr-only");
  labelElement.setAttribute("for", `edit${label}`);
  return labelElement;
};

const startEdit = (item) => {
  const display = item.querySelector(".task-display");
  const buttons = item.querySelectorAll(".edit-btn, .delete-btn, .completed-btn");
  const editButton = item.querySelector(".edit-btn");

  const editForm = document.createElement("form");
  editForm.className = "edit-form";
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Save";
  editForm.append(
    makeLabel("Title"),
    makeInput("title", item.dataset.title, "Title"),
    save,
    makeButton("cancel-btn", "Cancel"),
    makeLabel("Description"),
    makeTextarea("description", item.dataset.description, "Description"),
    ...detailFields.map(([field, label]) => makeLabel(label)),
    ...detailFields.map(([field, label]) =>
      makeInput(field, item.dataset[field], label, field === "deadline" ? "date" : "text"),
    ),
  );

  display.replaceWith(editForm);
  buttons.forEach((button) => {
    button.hidden = true;
  });

  editForm.querySelector('input[name="title"]').focus();

  editForm.querySelector(".cancel-btn").addEventListener("click", () => {
    editForm.replaceWith(display);
    buttons.forEach((button) => {
      button.hidden = false;
    });
    editButton.focus();
  });

  editForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const data = new FormData(editForm);
    const task = Object.fromEntries(data);

    // A failed save leaves the form open with the edits still in it.
    save.disabled = true;
    try {
      const saved = await fetchJSON(`/tasks/${item.dataset.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(task),
      });
      setData(item, saved);
      fillDisplay(display, saved);
      editForm.replaceWith(display);
      buttons.forEach((button) => {
        button.hidden = false;
      });
      editButton.focus();
    } catch (error) {
      alert(`Your changes were not saved. ${error.message}`);
    } finally {
      save.disabled = false;
    }
  });
};

list.addEventListener("click", async (event) => {
  if (event.target.matches(".edit-btn")) {
    startEdit(event.target.closest("li"));
    return;
  }

  if (event.target.matches(".priority-btn")) {
    const item = event.target.closest("li");
    const id = item.dataset.id;
    try {
      const updated = await fetchJSON(`/tasks/${id}/priority`, {
        method: "PATCH",
      });
      item.dataset.priority = updated.priority;
      item.querySelector(".priority-btn").setAttribute("aria-pressed", updated.priority);
    } catch (error) {
      alert(`Your priority status was not updated. ${error.message}`);
    }
    return;
  }

  if (event.target.matches(".completed-btn")) {
    const item = event.target.closest("li");
    const id = item.dataset.id;
    try {
      const updated = await fetchJSON(`/tasks/${id}/completed`, {
        method: "PATCH",
      });
      item.dataset.completed = updated.completed;
      item.dataset.status = updated.status;
      const display = item.querySelector(".task-display");
      fillDisplay(display, updated);

      item.querySelector(".completed-btn").setAttribute("aria-pressed", updated.completed);
    } catch (error) {
      alert(`Your completed status was not updated. ${error.message}`);
    }
    return;
  }

  if (!event.target.matches(".delete-btn")) return;

  const button = event.target;
  const item = button.closest("li");
  const id = item.dataset.id;

  const previousItem = item.previousElementSibling;
  const nextItem = item.nextElementSibling;
  if (previousItem) {
    previousItem.querySelector(".delete-btn").focus();
  } else if (nextItem) {
    nextItem.querySelector(".delete-btn").focus();
  } else {
    document.querySelector('input[name="title"]').focus();
  }

  button.disabled = true;
  try {
    await fetchJSON(`/tasks/${id}`, { method: "DELETE" });
    item.remove();
  } catch (error) {
    alert(`That task was not deleted. ${error.message}`);
    button.disabled = false;
  }
});
