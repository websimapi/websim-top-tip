import { jsxDEV } from "react/jsx-dev-runtime";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { WebsimSocket, useQuery } from "@websim/use-query";
const room = new WebsimSocket();
const COLLECTION_NAME = "project_tip_contributions_v2";
async function fetchAllTipComments(projectId, onProgress) {
  let allComments = [];
  let hasNextPage = true;
  let afterCursor = null;
  let pageNum = 0;
  while (hasNextPage) {
    const params = new URLSearchParams({ only_tips: "true", first: "100" });
    if (afterCursor) {
      params.append("after", afterCursor);
    }
    try {
      const response = await fetch(`/api/v1/projects/${projectId}/comments?${params}`);
      if (!response.ok) {
        if (response.status === 403 || response.status === 404) {
          onProgress(`(Project ${projectId} comments not accessible, skipping)`);
        } else {
          console.error("Failed to fetch comments:", response.statusText);
        }
        break;
      }
      const data = await response.json();
      const { data: comments, meta } = data.comments;
      if (comments.length > 0) {
        allComments.push(...comments);
      }
      hasNextPage = meta.has_next_page;
      afterCursor = meta.end_cursor;
      pageNum++;
    } catch (error) {
      console.error("Error fetching comments for project " + projectId, error);
      hasNextPage = false;
    }
  }
  return allComments;
}
function processTips(comments) {
  const userTips = /* @__PURE__ */ new Map();
  comments.forEach((item) => {
    const comment = item.comment;
    if (comment && comment.author && comment.card_data && comment.card_data.type === "tip_comment") {
      const { author, card_data } = comment;
      const existingEntry = userTips.get(author.id);
      if (existingEntry) {
        existingEntry.total_tipped += card_data.credits_spent;
      } else {
        userTips.set(author.id, {
          total_tipped: card_data.credits_spent,
          username: author.username,
          tipper_user_id: author.id
        });
      }
    }
  });
  return Array.from(userTips.values());
}
async function syncProjectTips(projectId, onProgress) {
  const allTipComments = await fetchAllTipComments(projectId, onProgress);
  if (allTipComments.length === 0) {
    return;
  }
  onProgress(`Found ${allTipComments.length} tips in project ${projectId}. Processing...`);
  const userTotalsInProject = processTips(allTipComments);
  if (userTotalsInProject.length > 0) {
    const upsertPromises = userTotalsInProject.map((userTotal) => {
      return room.collection(COLLECTION_NAME).upsert({
        id: `${projectId}-${userTotal.tipper_user_id}`,
        project_id: projectId,
        tipper_user_id: userTotal.tipper_user_id,
        total_tipped: userTotal.total_tipped
      });
    });
    await Promise.all(upsertPromises);
  }
  onProgress(`Synced ${userTotalsInProject.length} users from project ${projectId}.`);
}
async function startGlobalScan(onProgress) {
  onProgress("Starting global scan of all public projects...");
  let hasNextPage = true;
  let afterCursor = null;
  let projectsScanned = 0;
  while (hasNextPage) {
    const params = new URLSearchParams({ first: "50" });
    if (afterCursor) {
      params.append("after", afterCursor);
    }
    try {
      const response = await fetch(`/api/v1/projects?${params}`);
      if (!response.ok) {
        onProgress("Error fetching projects list. Halting scan.");
        break;
      }
      const projectData = await response.json();
      const { data: projectItems, meta } = projectData.projects;
      for (const item of projectItems) {
        if (item.project && item.project.id) {
          onProgress(`Scanning project ${projectsScanned + 1}: ${item.project.title || item.project.id}`);
          await syncProjectTips(item.project.id, onProgress);
        }
        projectsScanned++;
      }
      onProgress(`Scanned a batch of projects. Total scanned so far: ${projectsScanned}.`);
      hasNextPage = meta.has_next_page;
      afterCursor = meta.end_cursor;
      if (!hasNextPage) {
        onProgress("Global scan complete! All public projects have been processed.");
      }
    } catch (error) {
      console.error("Error during global scan:", error);
      onProgress("An error occurred during the global scan. It may resume later.");
      hasNextPage = false;
    }
  }
}
function Leaderboard() {
  const leaderboardQuery = `
    SELECT
      ptc.tipper_user_id,
      SUM(ptc.total_tipped) as grand_total,
      u.username
    FROM public.${COLLECTION_NAME} ptc
    JOIN public.user u ON u.id = ptc.tipper_user_id
    GROUP BY ptc.tipper_user_id, u.username
    ORDER BY grand_total DESC
    LIMIT 20
  `;
  const { data: leaderboard, loading } = useQuery(room.query(leaderboardQuery));
  if (loading && !leaderboard) {
    return /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: "Loading Leaderboard..." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 159,
      columnNumber: 12
    }, this);
  }
  if (!leaderboard || leaderboard.length === 0) {
    return /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: "No tip data found yet. Be the first to contribute!" }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 163,
      columnNumber: 12
    }, this);
  }
  return /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6", children: [
    /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-4 text-center text-amber-300", children: "Top Tippers" }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 168,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("ol", { className: "list-decimal list-inside space-y-3", children: leaderboard.map((entry, index) => /* @__PURE__ */ jsxDEV("li", { className: "p-3 bg-gray-700 rounded-md flex items-center justify-between", children: [
      /* @__PURE__ */ jsxDEV("div", { className: "flex items-center", children: [
        /* @__PURE__ */ jsxDEV("span", { className: "text-lg font-bold mr-3 text-amber-400", children: [
          index + 1,
          "."
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 173,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV("img", { src: `https://images.websim.com/avatar/${entry.username}`, className: "w-8 h-8 rounded-full mr-3", alt: entry.username }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 174,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV("a", { href: `https://websim.com/@${entry.username}`, target: "_blank", rel: "noopener noreferrer", className: "font-semibold hover:underline", children: entry.username }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 175,
          columnNumber: 15
        }, this)
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 172,
        columnNumber: 13
      }, this),
      /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-lg text-green-400", children: [
        entry.grand_total.toLocaleString(),
        " Credits"
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 177,
        columnNumber: 13
      }, this)
    ] }, entry.tipper_user_id, true, {
      fileName: "<stdin>",
      lineNumber: 171,
      columnNumber: 11
    }, this)) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 169,
      columnNumber: 7
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 167,
    columnNumber: 5
  }, this);
}
function App() {
  const [statusMessage, setStatusMessage] = useState("Initializing...");
  const [currentSyncMessage, setCurrentSyncMessage] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  useEffect(() => {
    async function init() {
      try {
        const project = await window.websim.getCurrentProject();
        if (!project || !project.id) {
          setStatusMessage("Could not get current project info.");
          return;
        }
        setStatusMessage("Syncing tips for the current project...");
        await syncProjectTips(project.id, setCurrentSyncMessage);
        setStatusMessage("Current project synced. Starting background scan of all projects...");
        startGlobalScan(setCurrentSyncMessage).then(() => {
          setStatusMessage("Global scan finished.");
          setTimeout(() => setStatusMessage(""), 5e3);
        });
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
    await startGlobalScan(setCurrentSyncMessage);
    setStatusMessage("Global scan finished.");
    setIsScanning(false);
    setTimeout(() => setStatusMessage(""), 5e3);
  };
  return /* @__PURE__ */ jsxDEV("div", { className: "container mx-auto p-4 font-sans", children: [
    /* @__PURE__ */ jsxDEV("div", { className: "text-center my-6", children: [
      /* @__PURE__ */ jsxDEV("h1", { className: "text-4xl font-extrabold text-white tracking-tight", children: "The Great Tip Hunt" }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 246,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("p", { className: "mt-2 text-lg text-gray-400", children: "Finding the most generous users across Websim, one project at a time." }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 247,
        columnNumber: 9
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 245,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "my-4 p-3 bg-gray-900 rounded-lg text-center min-h-[6rem] flex flex-col justify-center items-center", children: [
      /* @__PURE__ */ jsxDEV("p", { className: `transition-opacity duration-500 text-amber-200`, children: statusMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 251,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("p", { className: "text-sm text-gray-400 h-8", children: currentSyncMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 254,
        columnNumber: 10
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 250,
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
        lineNumber: 258,
        columnNumber: 9
      },
      this
    ) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 257,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV(Leaderboard, {}, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 267,
      columnNumber: 7
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 244,
    columnNumber: 5
  }, this);
}
const root = createRoot(document.getElementById("root"));
root.render(/* @__PURE__ */ jsxDEV(App, {}, void 0, false, {
  fileName: "<stdin>",
  lineNumber: 273,
  columnNumber: 13
}));
