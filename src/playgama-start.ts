import bridge from "@playgama/bridge";
import { initializePlaygamaProgress } from "./progress";
import { initializePlaygamaRewards } from "./rewarded";
import "./style.css";

const start = async () => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Playgama startup timed out")), 20_000);
  });
  try {
    await Promise.race([bridge.initialize(), deadline]);
    initializePlaygamaRewards(bridge);
    await Promise.race([initializePlaygamaProgress(bridge.storage), deadline]);
  } finally {
    clearTimeout(timer);
  }
  await import("./main");
};

void start().catch(error => {
  console.error("Playgama initialization failed", error);
  const notice = document.getElementById("playgama-start-error");
  const retry = document.getElementById("playgama-start-retry");
  if (!(notice instanceof HTMLDialogElement) || !retry) return;
  notice.addEventListener("cancel", event => event.preventDefault());
  retry.addEventListener("click", () => location.reload());
  notice.showModal();
});
