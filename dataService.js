import { COLLECTION_NAME, SCANNED_PROJECTS_COLLECTION } from './constants.js';

let room;

export function initializeRoom(websimSocket) {
  room = websimSocket;
}

export async function getProjectStats(projectId) {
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

export async function shouldRescanProject(projectId) {
  try {
    // Check if project was scanned recently
    const scannedData = await room.collection(SCANNED_PROJECTS_COLLECTION).filter({ project_id: projectId }).getList();
    
    if (scannedData.length === 0) {
      return true; // Never scanned before
    }
    
    const lastScan = scannedData[0];
    const lastScannedTime = new Date(lastScan.last_scanned_at);
    const hoursSinceLastScan = (Date.now() - lastScannedTime.getTime()) / (1000 * 60 * 60);
    
    // Don't rescan if scanned within last 4 hours unless there are new comments
    if (hoursSinceLastScan < 4) {
      // Check if there are new comments since last scan
      const params = new URLSearchParams({ first: '1' });
      const response = await fetch(`/api/v1/projects/${projectId}/comments?${params}`);
      if (!response.ok) return false;
      
      const data = await response.json();
      const currentCommentCount = data.comments.meta.count || 0;
      
      return currentCommentCount > lastScan.last_comment_count;
    }
    
    return true; // Rescan if more than 4 hours passed
  } catch (error) {
    console.error("Error checking if should rescan:", error);
    return true; // Default to scanning on error
  }
}

export async function updateScannedProjectRecord(projectId, commentCount) {
  try {
    await room.collection(SCANNED_PROJECTS_COLLECTION).upsert({
      project_id: projectId,
      last_scanned_at: new Date().toISOString(),
      last_comment_count: commentCount
    });
  } catch (error) {
    console.error("Error updating scanned project record:", error);
  }
}

export async function fetchAllTipComments(projectId, onProgress) {
  let allComments = [];
  let hasNextPage = true;
  let afterCursor = null;
  let pageNum = 0;
  let totalCommentCount = 0;

  while (hasNextPage) {
    const params = new URLSearchParams({ only_tips: 'true', first: '100' });
    if (afterCursor) {
      params.append('after', afterCursor);
    }
    try {
      const response = await fetch(`/api/v1/projects/${projectId}/comments?${params}`);
      if (!response.ok) {
        // Many projects have comments disabled, this is expected.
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

export function processTips(comments) {
  const userTips = new Map();
  comments.forEach(item => {
    const comment = item.comment;
    if (comment && comment.author && comment.card_data && comment.card_data.type === 'tip_comment') {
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

export async function syncProjectTips(projectId, onProgress) {
    const shouldScan = await shouldRescanProject(projectId);
    if (!shouldScan) {
        onProgress(`Project ${projectId} was recently scanned with no new activity. Skipping.`);
        return;
    }

    const result = await fetchAllTipComments(projectId, onProgress);
    const { comments: allTipComments, totalCommentCount } = result;
    
    if (allTipComments.length === 0) {
        // Update record even if no tips found
        await updateScannedProjectRecord(projectId, totalCommentCount);
        return;
    }
    
    onProgress(`Found ${allTipComments.length} tips in project ${projectId}. Processing...`);

    const userTotalsInProject = processTips(allTipComments);

    if (userTotalsInProject.length > 0) {
        const upsertPromises = userTotalsInProject.map(userTotal => {
            return room.collection(COLLECTION_NAME).upsert({
                id: `${projectId}-${userTotal.tipper_user_id}`,
                project_id: projectId,
                tipper_user_id: userTotal.tipper_user_id,
                username: userTotal.username,
                total_tipped: userTotal.total_tipped,
            });
        });
        await Promise.all(upsertPromises);
    }
    
    // Update the scanned project record
    await updateScannedProjectRecord(projectId, totalCommentCount);
    onProgress(`Synced ${userTotalsInProject.length} users from project ${projectId}.`);
}

export async function getTopTipProjects(limit = 100) {
  try {
    // First try to get projects that already have tip data
    const existingTipProjects = await room.query(`
      SELECT DISTINCT project_id, SUM(total_tipped) as project_total
      FROM public.project_tip_contributions_v3
      GROUP BY project_id
      ORDER BY SUM(total_tipped) DESC
      LIMIT ${limit}
    `).getList();
    
    if (existingTipProjects && existingTipProjects.length > 0) {
      return existingTipProjects.map(p => ({ project: { id: p.project_id } }));
    }
    
    // If no existing tip data, fall back to regular project listing
    const params = new URLSearchParams({ first: limit.toString(), posted: 'true' });
    const response = await fetch(`/api/v1/projects?${params}`);
    if (!response.ok) return [];
    
    const data = await response.json();
    return data.projects.data || [];
  } catch (error) {
    console.error("Error getting top tip projects:", error);
    return [];
  }
}

export async function scanUserTipsAcrossProjects(userId, username, onProgress) {
  onProgress(`Scanning for missing tips by ${username}...`);
  
  let tipsFound = 0;
  let projectsScanned = 0;
  
  // First, get projects the user has already tipped on from our database
  const existingTipProjects = await room.collection(COLLECTION_NAME).filter({ 
    tipper_user_id: userId 
  }).getList();
  
  const existingProjectIds = new Set(existingTipProjects.map(tip => tip.project_id));
  onProgress(`Found ${existingTipProjects.length} projects ${username} has already tipped on in our database.`);
  
  // Get projects the user has liked (more targeted than random popular projects)
  let likedProjects = [];
  try {
    const response = await fetch(`/api/v1/users/${userId}/likes?first=100`);
    if (response.ok) {
      const data = await response.json();
      likedProjects = data.likes.data || [];
      onProgress(`Found ${likedProjects.length} projects ${username} has liked. Checking these for missing tips...`);
    } else {
      onProgress(`Could not fetch liked projects for ${username}, falling back to popular projects.`);
    }
  } catch (error) {
    console.error("Error fetching user likes:", error);
    onProgress(`Error fetching liked projects for ${username}, falling back to popular projects.`);
  }
  
  // Create a list of projects to scan (liked projects + some popular ones)
  let projectsToScan = [];
  
  // Add liked projects first (most likely to have tips)
  for (const likeItem of likedProjects) {
    if (likeItem.project && likeItem.project.id) {
      projectsToScan.push({
        project: { id: likeItem.project.id },
        source: 'liked'
      });
    }
  }
  
  // If we don't have many liked projects, add some popular projects
  if (projectsToScan.length < 50) {
    const topProjects = await getTopTipProjects(100);
    for (const item of topProjects) {
      if (item.project && item.project.id) {
        // Only add if not already in our list
        const alreadyAdded = projectsToScan.some(p => p.project.id === item.project.id);
        if (!alreadyAdded) {
          projectsToScan.push({
            project: { id: item.project.id },
            source: 'popular'
          });
        }
      }
    }
  }
  
  onProgress(`Scanning ${projectsToScan.length} targeted projects for ${username}'s tips...`);
  
  for (const item of projectsToScan) {
    if (item.project && item.project.id) {
      projectsScanned++;
      const sourceLabel = item.source === 'liked' ? '(liked)' : '(popular)';
      onProgress(`Scanning project ${projectsScanned}/${projectsToScan.length}: ${item.project.id} ${sourceLabel}`);
      
      // Check if we already have data for this user in this project
      if (existingProjectIds.has(item.project.id)) {
        continue; // Skip if we already have data for this user in this project
      }
      
      // Fetch tip comments for this project
      const result = await fetchAllTipComments(item.project.id, () => {});
      const { comments: allTipComments } = result;
      
      // Look for tips from this specific user
      const userTips = allTipComments.filter(item => {
        const comment = item.comment;
        return comment && 
               comment.author && 
               comment.author.id === userId && 
               comment.card_data && 
               comment.card_data.type === 'tip_comment';
      });
      
      if (userTips.length > 0) {
        // Calculate total tips from this user in this project
        const totalTipped = userTips.reduce((sum, item) => {
          return sum + (item.comment.card_data.credits_spent || 0);
        }, 0);
        
        // Add to database
        await room.collection(COLLECTION_NAME).upsert({
          id: `${item.project.id}-${userId}`,
          project_id: item.project.id,
          tipper_user_id: userId,
          username: username,
          total_tipped: totalTipped,
        });
        
        tipsFound++;
        const sourceLabel = item.source === 'liked' ? 'liked' : 'popular';
        onProgress(`Found ${userTips.length} tips (${totalTipped} credits) from ${username} in ${sourceLabel} project ${item.project.id}`);
      }
    }
  }
  
  onProgress(`Scan complete! Found ${tipsFound} new tip records for ${username} across ${projectsScanned} projects.`);
  return tipsFound;
}

export async function startGlobalScan(onProgress) {
  onProgress("Getting top tip projects...");
  const topProjects = await getTopTipProjects(50);
  
  let scannedCount = 0;
  for (const item of topProjects) {
    if (item.project && item.project.id) {
      scannedCount++;
      onProgress(`Scanning project ${scannedCount}/${topProjects.length}: ${item.project.id}`);
      await syncProjectTips(item.project.id, () => {});
    }
  }
  
  onProgress(`Global scan complete! Scanned ${scannedCount} projects.`);
}