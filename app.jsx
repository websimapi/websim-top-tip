import { jsxDEV } from "react/jsx-dev-runtime";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { WebsimSocket, useQuery } from "@websim/use-query";
const room = new WebsimSocket();
const COLLECTION_NAME = "project_tip_contributions_v3";
const SCANNED_PROJECTS_COLLECTION = "scanned_projects";
async function getProjectStats(projectId) {
  try {
    const response = await fetch(`/api/v1/projects/${projectId}/stats`);
    if (!response.ok) return null;
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Error fetching project stats:", error);
    return null;
  }
}
async function shouldRescanProject(projectId) {
  try {
    const scannedData = await room.collection(SCANNED_PROJECTS_COLLECTION).filter({ project_id: projectId }).getList();
    if (scannedData.length === 0) {
      return true;
    }
    const lastScan = scannedData[0];
    const lastScannedTime = new Date(lastScan.last_scanned_at);
    const hoursSinceLastScan = (Date.now() - lastScannedTime.getTime()) / (1e3 * 60 * 60);
    if (hoursSinceLastScan < 4) {
      const params = new URLSearchParams({ first: "1" });
      const response = await fetch(`/api/v1/projects/${projectId}/comments?${params}`);
      if (!response.ok) return false;
      const data = await response.json();
      const currentCommentCount = data.comments.meta.count || 0;
      return currentCommentCount > lastScan.last_comment_count;
    }
    return true;
  } catch (error) {
    console.error("Error checking if should rescan:", error);
    return true;
  }
}
async function updateScannedProjectRecord(projectId, commentCount) {
  try {
    await room.collection(SCANNED_PROJECTS_COLLECTION).upsert({
      project_id: projectId,
      last_scanned_at: (/* @__PURE__ */ new Date()).toISOString(),
      last_comment_count: commentCount
    });
  } catch (error) {
    console.error("Error updating scanned project record:", error);
  }
}
async function fetchAllTipComments(projectId, onProgress) {
  let allComments = [];
  let hasNextPage = true;
  let afterCursor = null;
  let pageNum = 0;
  let totalCommentCount = 0;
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
      if (pageNum === 0) {
        totalCommentCount = meta.count || 0;
      }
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
  return { comments: allComments, totalCommentCount };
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
  const shouldScan = await shouldRescanProject(projectId);
  if (!shouldScan) {
    onProgress(`Project ${projectId} was recently scanned with no new activity. Skipping.`);
    return;
  }
  const result = await fetchAllTipComments(projectId, onProgress);
  const { comments: allTipComments, totalCommentCount } = result;
  if (allTipComments.length === 0) {
    await updateScannedProjectRecord(projectId, totalCommentCount);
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
        username: userTotal.username,
        total_tipped: userTotal.total_tipped
      });
    });
    await Promise.all(upsertPromises);
  }
  await updateScannedProjectRecord(projectId, totalCommentCount);
  onProgress(`Synced ${userTotalsInProject.length} users from project ${projectId}.`);
}
async function getTopTipProjects(limit = 100) {
  try {
    const existingTipProjects = await room.query(`
      SELECT DISTINCT project_id, SUM(total_tipped) as project_total
      FROM public.project_tip_contributions_v3
      GROUP BY project_id
      ORDER BY SUM(total_tipped) DESC
      LIMIT ${limit}
    `).getList();
    if (existingTipProjects && existingTipProjects.length > 0) {
      return existingTipProjects.map((p) => ({ project: { id: p.project_id } }));
    }
    const params = new URLSearchParams({ first: limit.toString(), posted: "true" });
    const response = await fetch(`/api/v1/projects?${params}`);
    if (!response.ok) return [];
    const data = await response.json();
    return data.projects.data || [];
  } catch (error) {
    console.error("Error getting top tip projects:", error);
    return [];
  }
}
async function startGlobalScan(onProgress) {
  onProgress("Starting intelligent scan prioritizing top tipping projects...");
  const topTipProjects = await getTopTipProjects(50);
  onProgress(`Found ${topTipProjects.length} high-priority projects to scan first.`);
  let projectsScanned = 0;
  for (const item of topTipProjects) {
    if (item.project && item.project.id) {
      onProgress(`Scanning high-priority project ${projectsScanned + 1}: ${item.project.id}`);
      await syncProjectTips(item.project.id, onProgress);
    }
    projectsScanned++;
  }
  onProgress(`Completed high-priority scan of ${projectsScanned} projects. Starting broader scan...`);
  let hasNextPage = true;
  let afterCursor = null;
  while (hasNextPage) {
    const params = new URLSearchParams({ first: "30", posted: "true" });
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
          const alreadyScanned = topTipProjects.some((tp) => tp.project.id === item.project.id);
          if (alreadyScanned) continue;
          onProgress(`Scanning project ${projectsScanned + 1}: ${item.project.title || item.project.id}`);
          await syncProjectTips(item.project.id, onProgress);
        }
        projectsScanned++;
      }
      onProgress(`Scanned batch. Total projects processed: ${projectsScanned}.`);
      hasNextPage = meta.has_next_page;
      afterCursor = meta.end_cursor;
      if (!hasNextPage) {
        onProgress("Global scan complete! All eligible projects have been processed.");
      }
    } catch (error) {
      console.error("Error during global scan:", error);
      onProgress("An error occurred during the global scan. It may resume later.");
      hasNextPage = false;
    }
  }
}
function UserTipsDetail({ user, onBack }) {
  const userTipsQuery = `
    SELECT
      ptc.project_id,
      ptc.total_tipped
    FROM public.project_tip_contributions_v3 ptc
    WHERE ptc.tipper_user_id = '${user.tipper_user_id}'
    ORDER BY ptc.total_tipped DESC
  `;
  const { data: userTips, loading } = useQuery(room.query(userTipsQuery));
  if (loading && !userTips) {
    return /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: "Loading user tips..." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 282,
      columnNumber: 12
    }, this);
  }
  const totalTipped = userTips ? userTips.reduce((sum, tip) => sum + tip.total_tipped, 0) : 0;
  return /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6", children: [
    /* @__PURE__ */ jsxDEV("div", { className: "flex items-center justify-between mb-6", children: [
      /* @__PURE__ */ jsxDEV("div", { className: "flex items-center", children: [
        /* @__PURE__ */ jsxDEV("img", { src: `https://images.websim.com/avatar/${user.username}`, className: "w-12 h-12 rounded-full mr-4", alt: user.username }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 291,
          columnNumber: 11
        }, this),
        /* @__PURE__ */ jsxDEV("div", { children: [
          /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold text-amber-300", children: [
            user.username,
            "'s Tips"
          ] }, void 0, true, {
            fileName: "<stdin>",
            lineNumber: 293,
            columnNumber: 13
          }, this),
          /* @__PURE__ */ jsxDEV("p", { className: "text-gray-400", children: [
            "Total tipped: ",
            /* @__PURE__ */ jsxDEV("span", { className: "text-green-400 font-bold", children: [
              totalTipped.toLocaleString(),
              " Credits"
            ] }, void 0, true, {
              fileName: "<stdin>",
              lineNumber: 294,
              columnNumber: 56
            }, this)
          ] }, void 0, true, {
            fileName: "<stdin>",
            lineNumber: 294,
            columnNumber: 13
          }, this)
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 292,
          columnNumber: 11
        }, this)
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 290,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV(
        "button",
        {
          onClick: onBack,
          className: "px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600",
          children: "\u2190 Back to Leaderboard"
        },
        void 0,
        false,
        {
          fileName: "<stdin>",
          lineNumber: 297,
          columnNumber: 9
        },
        this
      )
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 289,
      columnNumber: 7
    }, this),
    !userTips || userTips.length === 0 ? /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: "No tip data found for this user." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 306,
      columnNumber: 9
    }, this) : /* @__PURE__ */ jsxDEV("div", { className: "space-y-3", children: [
      /* @__PURE__ */ jsxDEV("h3", { className: "text-lg font-semibold text-white mb-4", children: [
        "Projects Tipped (",
        userTips.length,
        ")"
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 309,
        columnNumber: 11
      }, this),
      userTips.map((tip, index) => /* @__PURE__ */ jsxDEV("div", { className: "p-3 bg-gray-700 rounded-md flex items-center justify-between", children: [
        /* @__PURE__ */ jsxDEV("div", { className: "flex items-center", children: [
          /* @__PURE__ */ jsxDEV("span", { className: "text-amber-400 font-bold mr-3", children: [
            index + 1,
            "."
          ] }, void 0, true, {
            fileName: "<stdin>",
            lineNumber: 313,
            columnNumber: 17
          }, this),
          /* @__PURE__ */ jsxDEV(
            "a",
            {
              href: `https://websim.com/p/${tip.project_id}`,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "font-semibold hover:underline text-blue-400",
              children: [
                "Project ",
                tip.project_id
              ]
            },
            void 0,
            true,
            {
              fileName: "<stdin>",
              lineNumber: 314,
              columnNumber: 17
            },
            this
          )
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 312,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-green-400", children: [
          tip.total_tipped.toLocaleString(),
          " Credits"
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 323,
          columnNumber: 15
        }, this)
      ] }, tip.project_id, true, {
        fileName: "<stdin>",
        lineNumber: 311,
        columnNumber: 13
      }, this))
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 308,
      columnNumber: 9
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 288,
    columnNumber: 5
  }, this);
}
function Leaderboard() {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [resultsPerPage] = useState(20);
  const offset = (currentPage - 1) * resultsPerPage;
  const leaderboardQuery = `
    SELECT
      ptc.tipper_user_id,
      ptc.username,
      SUM(ptc.total_tipped) as grand_total
    FROM public.project_tip_contributions_v3 ptc
    WHERE ptc.username ILIKE '%${searchTerm}%'
    GROUP BY ptc.tipper_user_id, ptc.username
    ORDER BY SUM(ptc.total_tipped) DESC
    LIMIT ${resultsPerPage}
    OFFSET ${offset}
  `;
  const countQuery = `
    SELECT COUNT(DISTINCT ptc.tipper_user_id) as total_count
    FROM public.project_tip_contributions_v3 ptc
    WHERE ptc.username ILIKE '%${searchTerm}%'
  `;
  const { data: leaderboard, loading } = useQuery(room.query(leaderboardQuery));
  const { data: countData } = useQuery(room.query(countQuery));
  const totalCount = countData && countData[0] ? countData[0].total_count : 0;
  const totalPages = Math.ceil(totalCount / resultsPerPage);
  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };
  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };
  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };
  const handleUserClick = (user) => {
    setSelectedUser(user);
  };
  const handleBackToLeaderboard = () => {
    setSelectedUser(null);
  };
  if (loading && !leaderboard) {
    return /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: "Loading Leaderboard..." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 391,
      columnNumber: 12
    }, this);
  }
  if (!leaderboard || leaderboard.length === 0) {
    return /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6", children: [
      /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-4 text-center text-amber-300", children: "Top Tippers" }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 397,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("div", { className: "mb-4", children: /* @__PURE__ */ jsxDEV(
        "input",
        {
          type: "text",
          placeholder: "Search for a tipper...",
          value: searchTerm,
          onChange: handleSearchChange,
          className: "w-full px-4 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 focus:outline-none focus:border-amber-500"
        },
        void 0,
        false,
        {
          fileName: "<stdin>",
          lineNumber: 399,
          columnNumber: 11
        },
        this
      ) }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 398,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: searchTerm ? `No tippers found matching "${searchTerm}"` : "No tip data found yet. Be the first to contribute!" }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 407,
        columnNumber: 9
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 396,
      columnNumber: 7
    }, this);
  }
  return /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6", children: [
    /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-4 text-center text-amber-300", children: "Top Tippers" }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 416,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "mb-4", children: /* @__PURE__ */ jsxDEV(
      "input",
      {
        type: "text",
        placeholder: "Search for a tipper...",
        value: searchTerm,
        onChange: handleSearchChange,
        className: "w-full px-4 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 focus:outline-none focus:border-amber-500"
      },
      void 0,
      false,
      {
        fileName: "<stdin>",
        lineNumber: 420,
        columnNumber: 9
      },
      this
    ) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 419,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "mb-4 text-sm text-gray-400 text-center", children: [
      "Showing ",
      (currentPage - 1) * resultsPerPage + 1,
      "-",
      Math.min(currentPage * resultsPerPage, totalCount),
      " of ",
      totalCount,
      " tippers",
      searchTerm && ` matching "${searchTerm}"`
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 430,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("ol", { className: "list-decimal list-inside space-y-3", start: (currentPage - 1) * resultsPerPage + 1, children: leaderboard.map((entry, index) => /* @__PURE__ */ jsxDEV("li", { className: "p-3 bg-gray-700 rounded-md flex items-center justify-between", children: [
      /* @__PURE__ */ jsxDEV("div", { className: "flex items-center", children: [
        /* @__PURE__ */ jsxDEV("span", { className: "text-lg font-bold mr-3 text-amber-400", children: [
          (currentPage - 1) * resultsPerPage + index + 1,
          "."
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 439,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV("img", { src: `https://images.websim.com/avatar/${entry.username}`, className: "w-8 h-8 rounded-full mr-3", alt: entry.username }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 440,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV(
          "button",
          {
            onClick: () => handleUserClick(entry),
            className: "font-semibold hover:underline text-white hover:text-amber-300 transition-colors",
            children: entry.username
          },
          void 0,
          false,
          {
            fileName: "<stdin>",
            lineNumber: 441,
            columnNumber: 15
          },
          this
        )
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 438,
        columnNumber: 13
      }, this),
      /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-lg text-green-400", children: [
        entry.grand_total.toLocaleString(),
        " Credits"
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 448,
        columnNumber: 13
      }, this)
    ] }, entry.tipper_user_id, true, {
      fileName: "<stdin>",
      lineNumber: 437,
      columnNumber: 11
    }, this)) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 435,
      columnNumber: 7
    }, this),
    totalPages > 1 && /* @__PURE__ */ jsxDEV("div", { className: "mt-6 flex justify-center items-center gap-4", children: [
      /* @__PURE__ */ jsxDEV(
        "button",
        {
          onClick: handlePreviousPage,
          disabled: currentPage === 1,
          className: "px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed disabled:text-gray-500",
          children: "Previous"
        },
        void 0,
        false,
        {
          fileName: "<stdin>",
          lineNumber: 456,
          columnNumber: 11
        },
        this
      ),
      /* @__PURE__ */ jsxDEV("div", { className: "flex items-center gap-2", children: [
        /* @__PURE__ */ jsxDEV("span", { className: "text-gray-400", children: "Page" }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 465,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-amber-300", children: currentPage }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 466,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "text-gray-400", children: "of" }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 467,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-amber-300", children: totalPages }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 468,
          columnNumber: 13
        }, this)
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 464,
        columnNumber: 11
      }, this),
      /* @__PURE__ */ jsxDEV(
        "button",
        {
          onClick: handleNextPage,
          disabled: currentPage === totalPages,
          className: "px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed disabled:text-gray-500",
          children: "Next"
        },
        void 0,
        false,
        {
          fileName: "<stdin>",
          lineNumber: 471,
          columnNumber: 11
        },
        this
      )
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 455,
      columnNumber: 9
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 415,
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
    await startGlobalScan(setCurrentSyncMessage);
    setStatusMessage("Global scan finished.");
    setIsScanning(false);
    setTimeout(() => setStatusMessage(""), 5e3);
  };
  return /* @__PURE__ */ jsxDEV("div", { className: "container mx-auto p-4 font-sans", children: [
    /* @__PURE__ */ jsxDEV("div", { className: "text-center my-6", children: [
      /* @__PURE__ */ jsxDEV("h1", { className: "text-4xl font-extrabold text-white tracking-tight", children: "The Great Tip Hunt" }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 540,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("p", { className: "mt-2 text-lg text-gray-400", children: "Finding the most generous users across Websim, one project at a time." }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 541,
        columnNumber: 9
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 539,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "my-4 p-3 bg-gray-900 rounded-lg text-center min-h-[6rem] flex flex-col justify-center items-center", children: [
      /* @__PURE__ */ jsxDEV("p", { className: `transition-opacity duration-500 text-amber-200`, children: statusMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 545,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("p", { className: "text-sm text-gray-400 h-8", children: currentSyncMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 548,
        columnNumber: 10
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 544,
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
        lineNumber: 552,
        columnNumber: 9
      },
      this
    ) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 551,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV(Leaderboard, {}, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 561,
      columnNumber: 7
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 538,
    columnNumber: 5
  }, this);
}
const root = createRoot(document.getElementById("root"));
root.render(/* @__PURE__ */ jsxDEV(App, {}, void 0, false, {
  fileName: "<stdin>",
  lineNumber: 567,
  columnNumber: 13
}));
