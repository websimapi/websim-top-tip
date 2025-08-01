import { jsxDEV } from "react/jsx-dev-runtime";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { room } from "./lib/websim.js";
import { syncProjectTips } from "./lib/data.js";
import { Leaderboard } from "./components/Leaderboard.jsx";
function App() {
  const [statusMessage, setStatusMessage] = useState("Initializing...");
  const [currentSyncMessage, setCurrentSyncMessage] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  useEffect(() => {
    async function init() {
      try {
        const project = await window.websim.getCurrentProject();
        if (!project || !project.id) {
          setStatusMessage("Could not get current project info. Scanning popular projects instead.");
          handleStartScan();
          return;
        }
        setStatusMessage("Syncing tips for the current project...");
        await syncProjectTips(project.id, setCurrentSyncMessage);
        setStatusMessage("Current project synced. Ready to scan all projects.");
        setTimeout(() => setStatusMessage(""), 5e3);
      } catch (e) {
        console.error(e);
        setStatusMessage("An error occurred during initialization.");
      }
    }
    init();
    const handleNewComment = async (event) => {
      const comment = event.comment;
      if (comment && comment.card_data && comment.card_data.type === "tip_comment") {
        setStatusMessage("New tip detected! Rescanning project to update leaderboard...");
        const project = await window.websim.getCurrentProject();
        if (project && project.id) {
          await syncProjectTips(project.id, setCurrentSyncMessage);
          setStatusMessage("Leaderboard updated with new tip.");
          setTimeout(() => setStatusMessage(""), 5e3);
        }
      }
    };
    window.websim.addEventListener("comment:created", handleNewComment);
    return () => window.websim.removeEventListener("comment:created", handleNewComment);
  }, []);
  const handleStartScan = async () => {
    setIsScanning(true);
    setStatusMessage("Starting global scan...");
    const { getTopTipProjects, syncProjectTips: syncProjectTips2 } = await import("./lib/data.js");
    try {
      const projectsToScan = await getTopTipProjects(100);
      setCurrentSyncMessage(`Found ${projectsToScan.length} projects to scan.`);
      for (let i = 0; i < projectsToScan.length; i++) {
        const item = projectsToScan[i];
        if (item.project && item.project.id) {
          setCurrentSyncMessage(`Scanning project ${i + 1}/${projectsToScan.length}: ${item.project.id}`);
          await syncProjectTips2(item.project.id, (msg) => {
          });
        }
      }
    } catch (e) {
      console.error("Global scan error", e);
      setCurrentSyncMessage("An error occurred during the global scan.");
    }
    setStatusMessage("Global scan finished.");
    setIsScanning(false);
    setTimeout(() => {
      setStatusMessage("");
      setCurrentSyncMessage("");
    }, 5e3);
  };
  return /* @__PURE__ */ jsxDEV("div", { className: "container mx-auto p-4 font-sans", children: [
    /* @__PURE__ */ jsxDEV("div", { className: "text-center my-6", children: [
      /* @__PURE__ */ jsxDEV("h1", { className: "text-4xl font-extrabold text-white tracking-tight", children: "The Great Tip Hunt" }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 88,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("p", { className: "mt-2 text-lg text-gray-400", children: "Finding the most generous users across Websim, one project at a time." }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 89,
        columnNumber: 9
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 87,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "my-4 p-3 bg-gray-900 rounded-lg text-center min-h-[6rem] flex flex-col justify-center items-center", children: [
      /* @__PURE__ */ jsxDEV("p", { className: `transition-opacity duration-500 text-amber-200`, children: statusMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 93,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("p", { className: "text-sm text-gray-400 h-8", children: currentSyncMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 96,
        columnNumber: 10
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 92,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "text-center mb-6", children: /* @__PURE__ */ jsxDEV(
      "button",
      {
        onClick: handleStartScan,
        disabled: isScanning,
        className: "bg-amber-500 hover:bg-amber-600 text-gray-900 font-bold py-2 px-4 rounded-lg transition-all duration-300 disabled:bg-gray-600 disabled:cursor-not-allowed disabled:text-gray-400",
        children: isScanning ? "Scanning All Projects..." : "Start Global Tip Scan"
      },
      void 0,
      false,
      {
        fileName: "<stdin>",
        lineNumber: 100,
        columnNumber: 9
      },
      this
    ) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 99,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV(Leaderboard, {}, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 109,
      columnNumber: 7
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 86,
    columnNumber: 5
  }, this);
}
const root = createRoot(document.getElementById("root"));
root.render(/* @__PURE__ */ jsxDEV(App, {}, void 0, false, {
  fileName: "<stdin>",
  lineNumber: 115,
  columnNumber: 13
}));
