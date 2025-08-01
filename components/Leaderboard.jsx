import { jsxDEV } from "react/jsx-dev-runtime";
import React, { useState } from "react";
import { useQuery } from "@websim/use-query";
import { room } from "../lib/websim.js";
import { ProjectTipDetails } from "./ProjectTipDetails.jsx";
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
    WHERE ptc.username ILIKE $1
    GROUP BY ptc.tipper_user_id, ptc.username
    ORDER BY grand_total DESC
    LIMIT $2
    OFFSET $3
  `;
  const countQuery = `
    SELECT COUNT(DISTINCT ptc.tipper_user_id) as total_count
    FROM public.project_tip_contributions_v3 ptc
    WHERE ptc.username ILIKE $1
  `;
  const { data: leaderboard, loading } = useQuery(room.query(leaderboardQuery, [`%${searchTerm}%`, resultsPerPage, offset]));
  const { data: countData } = useQuery(room.query(countQuery, [`%${searchTerm}%`]));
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
  const handleCloseDetails = () => {
    setSelectedUser(null);
  };
  if (loading && !leaderboard) {
    return /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: "Loading Leaderboard..." }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 65,
      columnNumber: 12
    }, this);
  }
  if (!leaderboard || leaderboard.length === 0) {
    return /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6", children: [
      /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-4 text-center text-amber-300", children: "Top Tippers" }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 71,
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
          lineNumber: 73,
          columnNumber: 11
        },
        this
      ) }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 72,
        columnNumber: 9
      }, this),
      /* @__PURE__ */ jsxDEV("div", { className: "text-center p-4", children: searchTerm ? `No tippers found matching "${searchTerm}"` : "No tip data found yet. Please wait for scanning to complete." }, void 0, false, {
        fileName: "<stdin>",
        lineNumber: 81,
        columnNumber: 9
      }, this)
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 70,
      columnNumber: 7
    }, this);
  }
  return /* @__PURE__ */ jsxDEV("div", { className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6", children: [
    /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-4 text-center text-amber-300", children: "Top Tippers" }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 90,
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
        lineNumber: 93,
        columnNumber: 9
      },
      this
    ) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 92,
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
      lineNumber: 102,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("ol", { className: "list-decimal list-inside space-y-3", start: (currentPage - 1) * resultsPerPage + 1, children: leaderboard.map((entry, index) => /* @__PURE__ */ jsxDEV("li", { className: "p-3 bg-gray-700 rounded-md flex items-center justify-between", children: [
      /* @__PURE__ */ jsxDEV("div", { className: "flex items-center", children: [
        /* @__PURE__ */ jsxDEV("span", { className: "text-lg font-bold mr-3 text-amber-400", children: [
          (currentPage - 1) * resultsPerPage + index + 1,
          "."
        ] }, void 0, true, {
          fileName: "<stdin>",
          lineNumber: 111,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV("img", { src: `https://images.websim.com/avatar/${entry.username}`, className: "w-8 h-8 rounded-full mr-3", alt: entry.username }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 112,
          columnNumber: 15
        }, this),
        /* @__PURE__ */ jsxDEV(
          "button",
          {
            onClick: () => handleUserClick(entry),
            className: "font-semibold hover:underline text-left cursor-pointer hover:text-amber-300 transition-colors",
            children: entry.username
          },
          void 0,
          false,
          {
            fileName: "<stdin>",
            lineNumber: 113,
            columnNumber: 15
          },
          this
        )
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 110,
        columnNumber: 13
      }, this),
      /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-lg text-green-400", children: [
        entry.grand_total.toLocaleString(),
        " Credits"
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 120,
        columnNumber: 13
      }, this)
    ] }, entry.tipper_user_id, true, {
      fileName: "<stdin>",
      lineNumber: 109,
      columnNumber: 11
    }, this)) }, void 0, false, {
      fileName: "<stdin>",
      lineNumber: 107,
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
          lineNumber: 127,
          columnNumber: 11
        },
        this
      ),
      /* @__PURE__ */ jsxDEV("div", { className: "flex items-center gap-2", children: [
        /* @__PURE__ */ jsxDEV("span", { className: "text-gray-400", children: "Page" }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 136,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-amber-300", children: currentPage }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 137,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "text-gray-400", children: "of" }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 138,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-amber-300", children: totalPages }, void 0, false, {
          fileName: "<stdin>",
          lineNumber: 139,
          columnNumber: 13
        }, this)
      ] }, void 0, true, {
        fileName: "<stdin>",
        lineNumber: 135,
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
          lineNumber: 142,
          columnNumber: 11
        },
        this
      )
    ] }, void 0, true, {
      fileName: "<stdin>",
      lineNumber: 126,
      columnNumber: 9
    }, this),
    selectedUser && /* @__PURE__ */ jsxDEV(
      ProjectTipDetails,
      {
        userId: selectedUser.tipper_user_id,
        username: selectedUser.username,
        onClose: handleCloseDetails
      },
      void 0,
      false,
      {
        fileName: "<stdin>",
        lineNumber: 153,
        columnNumber: 9
      },
      this
    )
  ] }, void 0, true, {
    fileName: "<stdin>",
    lineNumber: 89,
    columnNumber: 5
  }, this);
}
export {
  Leaderboard
};
