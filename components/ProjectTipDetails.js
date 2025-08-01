import React, { useState } from 'react';
import { useQuery } from '@websim/use-query';
import { scanUserTipsAcrossProjects } from '../dataService.js';

let room;

export function initializeProjectTipDetailsRoom(websimSocket) {
  room = websimSocket;
}

export function ProjectTipDetails({ userId, username, onClose }) {
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  
  const { data: projectTips, loading } = useQuery(room.query(
    'SELECT ptc.project_id, ptc.total_tipped FROM public.project_tip_contributions_v3 ptc WHERE ptc.tipper_user_id = $1 ORDER BY ptc.total_tipped DESC',
    [userId]
  ), [refreshTrigger]);

  const handleScanForMissingTips = async () => {
    setIsScanning(true);
    setScanMessage("Starting scan for missing tips...");
    
    try {
      const tipsFound = await scanUserTipsAcrossProjects(userId, username, setScanMessage);
      
      if (tipsFound > 0) {
        setScanMessage(`Scan complete! Found ${tipsFound} new tip records. Refreshing data...`);
        // Force refresh by incrementing the trigger
        setTimeout(() => {
          setRefreshTrigger(prev => prev + 1);
          setScanMessage('');
        }, 2000);
      } else {
        setScanMessage("Scan complete! No new tip data found.");
        setTimeout(() => setScanMessage(''), 3000);
      }
    } catch (error) {
      console.error("Error scanning for missing tips:", error);
      setScanMessage("Error occurred during scan.");
      setTimeout(() => setScanMessage(''), 3000);
    } finally {
      setIsScanning(false);
    }
  };

  if (loading) {
    return React.createElement('div', {
      className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
    },
      React.createElement('div', {
        className: "bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto"
      },
        React.createElement('div', {
          className: "text-center"
        }, "Loading project tips...")
      )
    );
  }

  return React.createElement('div', {
    className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
  },
    React.createElement('div', {
      className: "bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto"
    },
      React.createElement('div', {
        className: "flex justify-between items-center mb-4"
      },
        React.createElement('h3', {
          className: "text-xl font-bold text-amber-300"
        },
          React.createElement('img', {
            src: `https://images.websim.com/avatar/${username}`,
            className: "w-8 h-8 rounded-full inline mr-2",
            alt: username
          }),
          `${username}'s Tipping History`
        ),
        React.createElement('button', {
          onClick: onClose,
          className: "text-gray-400 hover:text-white text-2xl"
        }, "×")
      ),
      
      // Scan for Missing Tips Button and Status
      React.createElement('div', {
        className: "mb-4 p-3 bg-gray-700 rounded-lg"
      },
        React.createElement('div', {
          className: "flex justify-between items-center mb-2"
        },
          React.createElement('span', {
            className: "text-sm text-gray-300"
          }, "Missing tips from database?"),
          React.createElement('button', {
            onClick: handleScanForMissingTips,
            disabled: isScanning,
            className: "bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-1 px-3 rounded transition-all duration-300 disabled:bg-gray-600 disabled:cursor-not-allowed"
          }, isScanning ? 'Scanning...' : 'Find Missing Tips')
        ),
        scanMessage && React.createElement('div', {
          className: "text-xs text-blue-300 mt-2"
        }, scanMessage)
      ),
      
      !projectTips || projectTips.length === 0 
        ? React.createElement('div', {
            className: "text-center text-gray-400"
          }, "No tipping data found for this user.")
        : React.createElement('div', {
            className: "space-y-3"
          },
            React.createElement('div', {
              className: "text-sm text-gray-400 mb-4"
            }, `Tipped on ${projectTips.length} project${projectTips.length !== 1 ? 's' : ''}`),
            ...projectTips.map((tip, index) =>
              React.createElement('div', {
                key: tip.project_id,
                className: "p-3 bg-gray-700 rounded-md flex items-center justify-between"
              },
                React.createElement('div', {
                  className: "flex items-center"
                },
                  React.createElement('span', {
                    className: "text-amber-400 font-bold mr-3"
                  }, `${index + 1}.`),
                  React.createElement('a', {
                    href: `https://websim.com/p/${tip.project_id}`,
                    target: "_blank",
                    rel: "noopener noreferrer",
                    className: "text-blue-400 hover:underline font-mono text-sm"
                  }, tip.project_id)
                ),
                React.createElement('span', {
                  className: "font-bold text-green-400"
                }, `${tip.total_tipped.toLocaleString()} Credits`)
              )
            )
          )
    )
  );
}