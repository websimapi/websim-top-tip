import { jsxDEV } from "react/jsx-dev-runtime";
import React, { useState } from "react";
import { useQuery } from "@websim/use-query";
import { room } from "../lib/websim.js";
import { scanUserTipsAcrossProjects } from "../lib/data.js";
function ProjectTipDetails({ userId, username, onClose }) {
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const { data: projectTips, loading } = useQuery(room.query(
    "SELECT ptc.project_id, ptc.total_tipped FROM public.project_tip_contributions_v3 ptc WHERE ptc.tipper_user_id = $1 ORDER BY ptc.total_tipped DESC",
    [userId]
  ), [refreshTrigger]);
  const handleScanForMissingTips = async () => {
    setIsScanning(true);
    setScanMessage("Starting scan for missing tips...");
    try {
      const tipsFound = await scanUserTipsAcrossProjects(userId, username, setScanMessage);
      if (tipsFound > 0) {
        setScanMessage(`Scan complete! Found ${tipsFound} new tip records. Refreshing data...`);
        setTimeout(() => {
          setRefreshTrigger((prev) => prev + 1);
          setScanMessage("");
        }, 2e3);
      } else {
        setScanMessage("Scan complete! No new tip data found.");
        setTimeout(() => setScanMessage(""), 3e3);
      }
    } catch (error) {
      console.error("Error scanning for missing tips:", error);
      setScanMessage("Error occurred during scan.");
      setTimeout(() => setScanMessage(""), 3e3);
    } finally {
      setIsScanning(false);
    }
  };
  if (loading) {
    return /* @__PURE__ */ jsxDEV("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto", children: /* @__PURE__ */ jsxDEV("div", { className: "text-center", children: "Loading project tips..." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 46,
      columnNumber: 11
    }, this) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 45,
      columnNumber: 9
    }, this) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 44,
      columnNumber: 7
    }, this);
  }
  return /* @__PURE__ */ jsxDEV("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto", children: [
    /* @__PURE__ */ jsxDEV("div", { className: "flex justify-between items-center mb-4", children: [
      /* @__PURE__ */ jsxDEV("h3", { className: "text-xl font-bold text-amber-300", children: [
        /* @__PURE__ */ jsxDEV("img", { src: `https://images.websim.com/avatar/${username}`, className: "w-8 h-8 rounded-full inline mr-2", alt: username }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 57,
          columnNumber: 13
        }, this),
        username,
        "'s Tipping History"
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 56,
        columnNumber: 11
      }, this),
      /* @__PURE__ */ jsxDEV(
        "button",
        {
          onClick: onClose,
          className: "text-gray-400 hover:text-white text-2xl",
          children: "\xD7"
        },
        void 0,
        false,
        {
          fileName: "<stdin>",
          lineNumber: 60,
          columnNumber: 11
        },
        this
      )
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 55,
      columnNumber: 9
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "mb-4 p-3 bg-gray-700 rounded-lg", children: [
      /* @__PURE__ */ jsxDEV("div", { className: "flex justify-between items-center mb-2", children: [
        /* @__PURE__ */ jsxDEV("span", { className: "text-sm text-gray-300", children: "Missing tips from database?" }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 70,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV(
          "button",
          {
            onClick: handleScanForMissingTips,
            disabled: isScanning,
            className: "bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-1 px-3 rounded transition-all duration-300 disabled:bg-gray-600 disabled:cursor-not-allowed",
            children: isScanning ? "Scanning..." : "Find Missing Tips"
          },
          void 0,
          false,
          {
            fileName: "<stdin>",
            lineNumber: 71,
            columnNumber: 13
          },
          this
        )
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 69,
        columnNumber: 11
      }, this),
      scanMessage && /* @__PURE__ */ jsxDEV("div", { className: "text-xs text-blue-300 mt-2", children: scanMessage }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 80,
        columnNumber: 13
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 68,
      columnNumber: 9
    }, this),
    !projectTips || projectTips.length === 0 ? /* @__PURE__ */ jsxDEV("div", { className: "text-center text-gray-400", children: "No tipping data found for this user." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 87,
      columnNumber: 11
    }, this) : /* @__PURE__ */ jsxDEV("div", { className: "space-y-3", children: [
      /* @__PURE__ */ jsxDEV("div", { className: "text-sm text-gray-400 mb-4", children: [
        "Tipped on ",
        projectTips.length,
        " project",
        projectTips.length !== 1 ? "s" : ""
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 90,
        columnNumber: 13
      }, this),
      projectTips.map((tip, index) => /* @__PURE__ */ jsxDEV("div", { className: "p-3 bg-gray-700 rounded-md flex items-center justify-between", children: [
        /* @__PURE__ */ jsxDEV("div", { className: "flex items-center", children: [
          /* @__PURE__ */ jsxDEV("span", { className: "text-amber-400 font-bold mr-3", children: [
            index + 1,
            "."
          ] }, void 0, true, {
            fileName: "<stdin>",
            lineNumber: 96,
            columnNumber: 19
          }, this),
          /* @__PURE__ */ jsxDEV(
            "a",
            {
              href: `https://websim.com/p/${tip.project_id}`,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "text-blue-400 hover:underline font-mono text-sm",
              children: tip.project_id
            },
            void 0,
            false,
            {
              fileName: "<stdin>",
              lineNumber: 97,
              columnNumber: 19
            },
            this
          )
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 95,
          columnNumber: 17
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-green-400", children: [
          tip.total_tipped.toLocaleString(),
          " Credits"
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 106,
          columnNumber: 17
        }, this)
      ] }, tip.project_id, true, {
        fileName: "<stdin>",
        lineNumber: 94,
        columnNumber: 15
      }, this))
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 89,
      columnNumber: 11
    }, this)
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 54,
    columnNumber: 7
  }, this) }, void 0, false, {
    fileName: "<stdin>",
    lineNumber: 53,
    columnNumber: 5
  }, this);
}
export {
  ProjectTipDetails
};
