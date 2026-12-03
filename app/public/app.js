/* global Framework7 */
"use strict";

new Framework7({ el: "#app", theme: "ios", darkMode: true });
const route = "session";
const title = document.querySelector("#availability");
const detail = document.querySelector("#availability-detail");
const retry = document.querySelector("#retry");
let current = 0;

async function refresh() {
  const requestId = ++current;
  retry.disabled = true;
  title.textContent = "Checking terminal availability…";
  detail.textContent = "";
  try {
    const response = await fetch(new URL("api/" + route, location.href), { cache: "no-store" });
    const body = await response.json();
    if (requestId !== current) return;
    if (body.code !== "pty-provider-unavailable") throw new Error("Availability is unknown.");
    title.textContent = "The shell could not be started";
    detail.textContent = body.error;
  } catch {
    if (requestId !== current) return;
    title.textContent = "Couldn’t Check Availability";
    detail.textContent = "Check your NeoCloud connection and try again.";
  } finally {
    if (requestId === current) retry.disabled = false;
  }
}

retry.addEventListener("click", refresh);
refresh();
