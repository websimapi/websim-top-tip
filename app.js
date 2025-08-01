import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { WebsimSocket } from '@websim/use-query';
import { initializeRoom, syncProjectTips, startGlobalScan } from './dataService.js';
import { Leaderboard, initializeLeaderboardRoom } from './components/Leaderboard.js';
import { initializeProjectTipDetailsRoom } from './components/ProjectTipDetails.js';

const room = new WebsimSocket();

// Initialize room for all modules
initializeRoom(room);
initializeLeaderboardRoom(room);
initializeProjectTipDetailsRoom(room);

function App() {
  const [statusMessage, setStatusMessage] = useState("Initializing...");
  const [currentSyncMessage, setCurrentSyncMessage] = useState('');
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const project = await window.websim.getCurrentProject();
        if (!project || !project.id) {
            setStatusMessage("Could not get current project info.");
            return;
        }
        setStatusMessage('Syncing tips for the current project...');
        await syncProjectTips(project.id, setCurrentSyncMessage);
        setStatusMessage('Current project synced. Ready to scan all projects.');
        setTimeout(() => setStatusMessage(""), 5000);

      } catch(e) {
        console.error(e);
        setStatusMessage("An error occurred during initialization.");
      }
    }

    init();

    const handleNewComment = async (event) => {
        const comment = event.comment;
        if (comment && comment.card_data && comment.card_data.type === 'tip_comment') {
            setStatusMessage("New tip detected! Rescanning project to update leaderboard...");
            const project = await window.websim.getCurrentProject();
            if(project && project.id) {
                await syncProjectTips(project.id, setCurrentSyncMessage);
                setStatusMessage("Leaderboard updated with new tip.");
                setTimeout(() => setStatusMessage(""), 5000); 
            }
        }
    };
    
    window.websim.addEventListener('comment:created', handleNewComment);
    return () => window.websim.removeEventListener('comment:created', handleNewComment);

  }, []);

  const handleStartScan = async () => {
      setIsScanning(true);
      setStatusMessage("Starting global scan...");
      await startGlobalScan(setCurrentSyncMessage);
      setStatusMessage("Global scan finished.");
      setIsScanning(false);
      setTimeout(() => setStatusMessage(""), 5000);
  }

  return React.createElement('div', {
    className: "container mx-auto p-4 font-sans"
  },
    React.createElement('div', {
      className: "text-center my-6"
    },
      React.createElement('h1', {
        className: "text-4xl font-extrabold text-white tracking-tight"
      }, "The Great Tip Hunt"),
      React.createElement('p', {
        className: "mt-2 text-lg text-gray-400"
      }, "Finding the most generous users across Websim, one project at a time.")
    ),

    React.createElement('div', {
      className: "my-4 p-3 bg-gray-900 rounded-lg text-center min-h-[6rem] flex flex-col justify-center items-center"
    },
      React.createElement('p', {
        className: "transition-opacity duration-500 text-amber-200"
      }, statusMessage),
      React.createElement('p', {
        className: "text-sm text-gray-400 h-8"
      }, currentSyncMessage)
    ),

    React.createElement('div', {
      className: "text-center mb-6"
    },
      React.createElement('button', {
        onClick: handleStartScan,
        disabled: isScanning,
        className: "bg-amber-500 hover:bg-amber-600 text-gray-900 font-bold py-2 px-4 rounded-lg transition-all duration-300 disabled:bg-gray-600 disabled:cursor-not-allowed disabled:text-gray-400"
      }, isScanning ? 'Scanning All Projects...' : 'Start Global Tip Scan')
    ),

    React.createElement(Leaderboard)
  );
}

const root = createRoot(document.getElementById('root'));
root.render(React.createElement(App));