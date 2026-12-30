const PAGE_SIZE = 10;
const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=80";
const appRoot = document.querySelector("main");
const state = {
  currentUser: appRoot?.dataset.currentUser || "Guest",
  activeApi: "/posts_api/",
  activeProfile: "Guest",
  searchQuery: "",
  posts: [],
  likes: [],
};

function getCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

async function api(url, options = {}) {
  const headers = {"X-CSRFToken": getCookie("csrftoken"), ...(options.headers || {})};
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {...options, headers});
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Request failed.");
  return payload;
}

async function loadPosts(apiUrl = "/posts_api/", profile = state.currentUser, page = 1) {
  state.activeApi = apiUrl;
  state.activeProfile = profile;
  const cards = document.querySelector("#card-holder");
  cards.replaceChildren();
  setStatus("Loading your feed…");

  try {
    const requests = [api(apiUrl), api("/networkusers/")];
    if (state.currentUser !== "Guest") requests.push(api("/liking_post/"));
    const [posts, users, likes = []] = await Promise.all(requests);
    renderProfile(profile, users);
    state.posts = posts;
    state.likes = likes;
    renderFeed(page);
  } catch (error) {
    setStatus(error.message, "danger");
  }
}

function renderFeed(page = 1) {
  const query = state.searchQuery.trim().toLocaleLowerCase();
  const matchingPosts = state.posts.filter(post =>
    !query || `${post.poster} ${post.post}`.toLocaleLowerCase().includes(query),
  );
  const cards = document.querySelector("#card-holder");
  cards.replaceChildren();

  if (state.posts.length === 0) {
    setStatus(state.activeApi.startsWith("/following_posts/")
      ? "No posts from people you follow yet."
      : "Nothing here yet. Start the conversation!");
    renderPagination(0, 1);
    return;
  }
  if (matchingPosts.length === 0) {
    setStatus("No posts match your search.");
    renderPagination(0, 1);
    return;
  }

  setStatus("");
  const totalPages = Math.ceil(matchingPosts.length / PAGE_SIZE);
  const activePage = Math.min(page, totalPages);
  const start = (activePage - 1) * PAGE_SIZE;
  matchingPosts.slice(start, start + PAGE_SIZE).forEach(post => renderPost(
    post,
    state.likes.some(like => like.post_id === post.id && like.status),
  ));
  renderPagination(totalPages, activePage);
}

function renderProfile(username, users) {
  const profile = users.find(user => user.username === username);
  document.querySelector(".profile-title").textContent = profile?.username || username;
  document.querySelector(".profileimage").src = profile?.image || DEFAULT_AVATAR;
  document.querySelector(".followers-counter").textContent = profile?.followers ?? 0;
  document.querySelector(".following-counter").textContent = profile?.following ?? 0;
  document.querySelector(".posts-counter").textContent = profile?.posts ?? 0;

  const followButton = document.querySelector(".followbutton");
  followButton.hidden = !profile || profile.username === state.currentUser || state.currentUser === "Guest";
  if (!followButton.hidden) {
    api(`/does_userFollow/${encodeURIComponent(username)}/`)
      .then(result => { followButton.textContent = result.status ? "Following" : "Follow"; })
      .catch(error => setStatus(error.message, "danger"));
  }
}

function renderPost(post, isLiked) {
  const card = document.createElement("article");
  card.className = "post-card surface-card";

  const header = document.createElement("div");
  header.className = "post-header";
  const avatar = document.createElement("img");
  avatar.className = "titleimage";
  avatar.src = post.image || DEFAULT_AVATAR;
  avatar.alt = "";
  avatar.loading = "lazy";

  const authorBlock = document.createElement("div");
  const author = document.createElement("button");
  author.className = "post-author";
  author.type = "button";
  author.textContent = post.poster;
  author.addEventListener("click", () => loadPosts(
    `/user_posts/${encodeURIComponent(post.poster)}/`,
    post.poster,
  ));
  const time = document.createElement("p");
  time.className = "post-meta";
  time.textContent = post.timestamp;
  authorBlock.append(author, time);
  header.append(avatar, authorBlock);

  const body = document.createElement("p");
  body.className = "post-body";
  body.dataset.postBody = "";
  body.textContent = post.post;

  const divider = document.createElement("hr");
  divider.className = "post-divider";
  const actions = document.createElement("div");
  actions.className = "post-actions";
  const count = document.createElement("p");
  count.className = "likecounter";
  count.textContent = `${post.total_likes} ${post.total_likes === 1 ? "like" : "likes"}`;
  const buttons = document.createElement("div");
  buttons.className = "d-flex gap-2";

  if (state.currentUser !== "Guest") {
    const likeButton = document.createElement("button");
    likeButton.className = `post-action${isLiked ? " is-liked" : ""}`;
    likeButton.type = "button";
    likeButton.innerHTML = `<i class="bi bi-heart${isLiked ? "-fill" : ""}" aria-hidden="true"></i> ${isLiked ? "Liked" : "Like"}`;
    likeButton.addEventListener("click", () => toggleLike(post, likeButton, count));
    buttons.appendChild(likeButton);
  }

  if (post.poster === state.currentUser) {
    const editButton = document.createElement("button");
    editButton.className = "post-action";
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => editPost(post, body, editButton));
    buttons.appendChild(editButton);
  }

  actions.append(count, buttons);
  card.append(header, body, divider, actions);
  document.querySelector("#card-holder").appendChild(card);
}

async function toggleLike(post, button, counter) {
  try {
    const result = await api("/liking_post/", {
      method: "POST",
      body: JSON.stringify({post_id: post.id}),
    });
    const count = Number.parseInt(counter.textContent, 10) + (result.status ? 1 : -1);
    counter.textContent = `${Math.max(0, count)} ${Math.max(0, count) === 1 ? "like" : "likes"}`;
    button.classList.toggle("is-liked", result.status);
    button.innerHTML = `<i class="bi bi-heart${result.status ? "-fill" : ""}" aria-hidden="true"></i> ${result.status ? "Liked" : "Like"}`;
  } catch (error) {
    setStatus(error.message, "danger");
  }
}

async function editPost(post, body, button) {
  if (button.textContent === "Edit") {
    const editor = document.createElement("textarea");
    editor.className = "post-edit-input";
    editor.maxLength = 1000;
    editor.value = body.textContent;
    body.replaceWith(editor);
    button.textContent = "Save";
    return;
  }

  const editor = button.closest(".post-card").querySelector(".post-edit-input");
  button.disabled = true;
  try {
    await api(`/post_api_byid/${post.id}/`, {
      method: "PUT",
      body: JSON.stringify({post: editor.value}),
    });
    await loadPosts(state.activeApi, state.activeProfile);
  } catch (error) {
    setStatus(error.message, "danger");
    button.disabled = false;
  }
}

function renderPagination(totalPages, activePage) {
  const nav = document.querySelector(".pagination");
  nav.replaceChildren();
  document.querySelector(".pagination-nav").hidden = totalPages <= 1;
  for (let page = 1; page <= totalPages; page++) {
    const item = document.createElement("li");
    item.className = `page-item${page === activePage ? " active" : ""}`;
    const link = document.createElement("button");
    link.className = "page-link";
    link.type = "button";
    link.textContent = page;
    link.setAttribute("aria-label", `Page ${page}`);
    link.addEventListener("click", () => renderFeed(page));
    item.appendChild(link);
    nav.appendChild(item);
  }
}

function filterPosts() {
  renderFeed(1);
}

function setStatus(message, type = "info") {
  const status = document.querySelector("#feed-status");
  status.replaceChildren();
  if (!message) return;
  const notice = document.createElement("div");
  notice.className = type === "danger" ? "alert alert-danger" : "alert alert-light border";
  notice.textContent = message;
  status.appendChild(notice);
}

function mountComposer() {
  const root = document.querySelector("#composer-root");
  const composer = document.querySelector(".posttextarea");
  if (state.currentUser === "Guest") {
    composer.hidden = true;
    return;
  }
  if (!root || !window.React || !window.ReactDOM) {
    setStatus("The post composer could not load. Check your connection and refresh.", "danger");
    return;
  }

  const h = window.React.createElement;
  function Composer() {
    const [text, setText] = window.React.useState("");
    const [busy, setBusy] = window.React.useState(false);

    async function submit(event) {
      event.preventDefault();
      const content = text.trim();
      if (!content || busy) return;
      setBusy(true);
      try {
        await window.NetworkApp.createPost(content);
        setText("");
      } catch (error) {
        setStatus(error.message, "danger");
      } finally {
        setBusy(false);
      }
    }

    return h("form", {onSubmit: submit},
      h("textarea", {
        className: "form-control composer-input",
        value: text,
        maxLength: 1000,
        placeholder: "Share a thought, a moment, or something you love…",
        "aria-label": "Write a post",
        onChange: event => setText(event.target.value),
      }),
      h("div", {className: "composer-controls"},
        h("span", {className: "character-count", "aria-live": "polite"}, `${text.length} / 1000`),
        h("button", {
          className: "btn btn-primary postbutton",
          type: "submit",
          disabled: busy || !text.trim(),
        }, h("i", {className: `bi ${busy ? "bi-hourglass-split" : "bi-send"} me-1`, "aria-hidden": "true"}),
        busy ? "Sharing…" : "Share post"),
      ),
    );
  }

  window.ReactDOM.createRoot(root).render(h(Composer));
}

function setupTheme() {
  const button = document.querySelector(".theme-toggle");
  const root = document.documentElement;
  const savedTheme = localStorage.getItem("network-theme");
  if (savedTheme === "dark" || savedTheme === "light") {
    root.dataset.bsTheme = savedTheme;
  }
  updateThemeButton();
  button.addEventListener("click", () => {
    root.dataset.bsTheme = root.dataset.bsTheme === "dark" ? "light" : "dark";
    localStorage.setItem("network-theme", root.dataset.bsTheme);
    updateThemeButton();
  });
}

function updateThemeButton() {
  const button = document.querySelector(".theme-toggle");
  const isDark = document.documentElement.dataset.bsTheme === "dark";
  button.innerHTML = `<i class="bi bi-${isDark ? "sun" : "moon-stars"}" aria-hidden="true"></i>`;
  button.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} theme`);
}

async function createPost(text) {
  await api("/posting_post/", {
    method: "POST",
    body: JSON.stringify({post: text}),
  });
  await loadPosts();
}

window.NetworkApp = {createPost, refresh: () => loadPosts()};

document.addEventListener("DOMContentLoaded", () => {
  setupTheme();
  mountComposer();

  document.querySelector(".all-posts")?.addEventListener("click", event => {
    event.preventDefault();
    document.querySelector("#feed-search").value = "";
    state.searchQuery = "";
    loadPosts("/posts_api/", state.currentUser);
  });
  document.querySelector(".following-link")?.addEventListener("click", event => {
    event.preventDefault();
    if (state.currentUser === "Guest") {
      setStatus("Sign in to see posts from people you follow.", "danger");
      return;
    }
    loadPosts("/following_posts/all/", state.currentUser);
  });
  document.querySelector(".followbutton")?.addEventListener("click", async event => {
    try {
      const result = await api("/users_followers/", {
        method: "POST",
        body: JSON.stringify({following: state.activeProfile}),
      });
      event.currentTarget.textContent = result.status ? "Following" : "Follow";
      await loadPosts(state.activeApi, state.activeProfile);
    } catch (error) {
      setStatus(error.message, "danger");
    }
  });
  document.querySelector("#feed-search")?.addEventListener("input", event => {
    state.searchQuery = event.target.value;
    filterPosts();
  });
  document.querySelector(".refresh-feed")?.addEventListener("click", () =>
    loadPosts(state.activeApi, state.activeProfile),
  );
  loadPosts();
});
