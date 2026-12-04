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

// After a card is deleted, focus lands on the Delete button of the closest
// card above it, then below it. Cards the user may not delete are skipped. With
// none left, focus goes to the first field of the Add task form.
const focusTargetAfterDelete = (item) => {
  for (const direction of ["previousElementSibling", "nextElementSibling"]) {
    for (let other = item[direction]; other; other = other[direction]) {
      const button = other.querySelector(".delete-btn:not([hidden])");
      if (button) return button;
    }
  }
  return document.querySelector('input[name="title"]');
};

// Swap the card's buttons for an inline "are you sure?" step. Nothing is sent
// to the server until the person chooses Yes.
const confirmDelete = (item) => {
  const buttons = item.querySelectorAll(":scope > button");
  const deleteButton = item.querySelector(".delete-btn");

  const prompt = document.createElement("span");
  prompt.className = "flex flex-wrap items-center justify-end gap-2";
  prompt.setAttribute("role", "group");

  const question = document.createElement("span");
  question.id = `confirm-delete-${item.dataset.id}`;
  question.textContent = `Delete "${item.dataset.title}"?`;
  prompt.setAttribute("aria-labelledby", question.id);

  const yes = makeButton("confirm-yes-btn btn border-2 border-rose-800 bg-rose-800 text-rose-50", "Yes, delete");
  const no = makeButton("confirm-no-btn btn border-2 border-gray-600 text-gray-800", "No, keep");
  // "No" goes last, where Delete was, so a double tap cannot delete the task.
  prompt.append(question, yes, no);

  buttons.forEach((button) => {
    button.hidden = true;
  });
  item.append(prompt);
  no.focus();

  const cancel = () => {
    prompt.remove();
    buttons.forEach((button) => {
      button.hidden = false;
    });
    deleteButton.focus();
  };

  no.addEventListener("click", cancel);
  prompt.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !yes.disabled) cancel();
  });

  yes.addEventListener("click", async () => {
    yes.disabled = true;
    no.disabled = true;
    try {
      await fetchJSON(`/tasks/${item.dataset.id}`, { method: "DELETE" });
      const target = focusTargetAfterDelete(item);
      item.remove();
      target.focus();
    } catch (error) {
      alert(`That task was not deleted. ${error.message}`);
      yes.disabled = false;
      no.disabled = false;
      cancel();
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

   if (event.target.matches(".delete-btn")) {
    confirmDelete(event.target.closest("li"));
  }
});
