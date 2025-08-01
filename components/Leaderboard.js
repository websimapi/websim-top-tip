import React, { useState } from 'react';
import { useQuery } from '@websim/use-query';
import { ProjectTipDetails } from './ProjectTipDetails.js';

let room;

export function initializeLeaderboardRoom(websimSocket) {
  room = websimSocket;
}

export function Leaderboard() {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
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
    setCurrentPage(1); // Reset to first page when searching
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
    return React.createElement('div', {
      className: "text-center p-4"
    }, "Loading Leaderboard...");
  }
    
  if (!leaderboard || leaderboard.length === 0) {
    return React.createElement('div', {
      className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6"
    },
      React.createElement('h2', {
        className: "text-2xl font-bold mb-4 text-center text-amber-300"
      }, "Top Tippers"),
      React.createElement('div', {
        className: "mb-4"
      },
        React.createElement('input', {
          type: "text",
          placeholder: "Search for a tipper...",
          value: searchTerm,
          onChange: handleSearchChange,
          className: "w-full px-4 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 focus:outline-none focus:border-amber-500"
        })
      ),
      React.createElement('div', {
        className: "text-center p-4"
      }, searchTerm ? `No tippers found matching "${searchTerm}"` : "No tip data found yet. Be the first to contribute!")
    );
  }

  return React.createElement('div', {
    className: "bg-gray-800 shadow-lg rounded-lg p-4 sm:p-6"
  },
    React.createElement('h2', {
      className: "text-2xl font-bold mb-4 text-center text-amber-300"
    }, "Top Tippers"),
    
    // Search Input
    React.createElement('div', {
      className: "mb-4"
    },
      React.createElement('input', {
        type: "text",
        placeholder: "Search for a tipper...",
        value: searchTerm,
        onChange: handleSearchChange,
        className: "w-full px-4 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 focus:outline-none focus:border-amber-500"
      })
    ),

    // Results Info
    React.createElement('div', {
      className: "mb-4 text-sm text-gray-400 text-center"
    }, `Showing ${((currentPage - 1) * resultsPerPage) + 1}-${Math.min(currentPage * resultsPerPage, totalCount)} of ${totalCount} tippers${searchTerm ? ` matching "${searchTerm}"` : ''}`),

    React.createElement('ol', {
      className: "list-decimal list-inside space-y-3",
      start: (currentPage - 1) * resultsPerPage + 1
    },
      ...leaderboard.map((entry, index) =>
        React.createElement('li', {
          key: entry.tipper_user_id,
          className: "p-3 bg-gray-700 rounded-md flex items-center justify-between"
        },
          React.createElement('div', {
            className: "flex items-center"
          },
            React.createElement('span', {
              className: "text-lg font-bold mr-3 text-amber-400"
            }, `${(currentPage - 1) * resultsPerPage + index + 1}.`),
            React.createElement('img', {
              src: `https://images.websim.com/avatar/${entry.username}`,
              className: "w-8 h-8 rounded-full mr-3",
              alt: entry.username
            }),
            React.createElement('button', {
              onClick: () => handleUserClick(entry),
              className: "font-semibold hover:underline text-left cursor-pointer hover:text-amber-300 transition-colors"
            }, entry.username)
          ),
          React.createElement('span', {
            className: "font-bold text-lg text-green-400"
          }, `${entry.grand_total.toLocaleString()} Credits`)
        )
      )
    ),

    // Pagination Controls
    totalPages > 1 && React.createElement('div', {
      className: "mt-6 flex justify-center items-center gap-4"
    },
      React.createElement('button', {
        onClick: handlePreviousPage,
        disabled: currentPage === 1,
        className: "px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed disabled:text-gray-500"
      }, "Previous"),
      
      React.createElement('div', {
        className: "flex items-center gap-2"
      },
        React.createElement('span', {
          className: "text-gray-400"
        }, "Page"),
        React.createElement('span', {
          className: "font-bold text-amber-300"
        }, currentPage),
        React.createElement('span', {
          className: "text-gray-400"
        }, "of"),
        React.createElement('span', {
          className: "font-bold text-amber-300"
        }, totalPages)
      ),
      
      React.createElement('button', {
        onClick: handleNextPage,
        disabled: currentPage === totalPages,
        className: "px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed disabled:text-gray-500"
      }, "Next")
    ),

    // Project Tip Details Modal
    selectedUser && React.createElement(ProjectTipDetails, {
      userId: selectedUser.tipper_user_id,
      username: selectedUser.username,
      onClose: handleCloseDetails
    })
  );
}