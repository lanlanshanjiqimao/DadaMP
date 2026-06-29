import { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { Activity, Comment } from '../types/activity';
import * as cloud from '../services/cloud';

interface ActivityState {
  activities: Activity[];
}

type Action =
  | { type: 'SET_ACTIVITIES'; payload: Activity[] }
  | { type: 'ADD_ACTIVITY'; payload: Activity }
  | { type: 'UPDATE_ACTIVITY'; payload: Activity };

const initialState: ActivityState = {
  activities: [],
};

function activityReducer(state: ActivityState, action: Action): ActivityState {
  switch (action.type) {
    case 'SET_ACTIVITIES':
      return { activities: action.payload };
    case 'ADD_ACTIVITY':
      return { activities: [action.payload, ...state.activities] };
    case 'UPDATE_ACTIVITY':
      return {
        activities: state.activities.map((a) =>
          a.id === action.payload.id ? action.payload : a,
        ),
      };
    default:
      return state;
  }
}

interface ActivityContextValue extends ActivityState {
  refresh: () => Promise<void>;
  createActivity: (activity: Omit<Activity, 'id' | 'createdAt'>) => Promise<Activity>;
  updateActivity: (activity: Activity) => Promise<void>;
  updateLocal: (activity: Activity) => void;
  addComment: (activityId: string, comment: Comment) => Promise<void>;
  deleteComment: (activityId: string, commentId: string) => Promise<void>;
  pinComment: (activityId: string, commentId: string) => Promise<void>;
  markReviewed: (activityId: string, reviewerId: string, revieweeIds: string[]) => Promise<void>;
}

const ActivityContext = createContext<ActivityContextValue | null>(null);

export function ActivityProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(activityReducer, initialState);

  useEffect(() => {
    refresh();

    const watcher = cloud.watchCollection(
      'activities',
      {},
      () => { refresh(); },
    );

    return () => { watcher.close(); };
  }, []);

  async function refresh() {
    try {
      const activities = await cloud.query<Activity>('activities', {}, {
        orderBy: { field: 'createdAt', order: 'desc' },
        limit: 100,
      });
      dispatch({ type: 'SET_ACTIVITIES', payload: activities });
    } catch (e) {
      console.warn('ActivityContext refresh failed:', e);
    }
  }

  async function createActivity(data: Omit<Activity, 'id' | 'createdAt'>): Promise<Activity> {
    const activity = { ...data, createdAt: new Date().toISOString() } as Activity;
    const id = await cloud.addDoc('activities', activity);
    const created = { ...activity, id };
    dispatch({ type: 'ADD_ACTIVITY', payload: created });
    return created;
  }

  async function updateActivity(activity: Activity) {
    dispatch({ type: 'UPDATE_ACTIVITY', payload: activity });
    cloud.updateDoc('activities', activity.id, activity).catch((e) => console.warn('updateActivity cloud failed:', e));
  }

  function updateLocal(activity: Activity) {
    dispatch({ type: 'UPDATE_ACTIVITY', payload: activity });
  }

  async function addComment(activityId: string, comment: Comment) {
    const activity = state.activities.find((a) => a.id === activityId);
    if (!activity) return;
    const updated = { ...activity, comments: [...activity.comments, comment] };
    dispatch({ type: 'UPDATE_ACTIVITY', payload: updated });
    await cloud.updateComments(activityId, 'add', { comment });
  }

  async function deleteComment(activityId: string, commentId: string) {
    const activity = state.activities.find((a) => a.id === activityId);
    if (!activity) return;
    const updated = { ...activity, comments: activity.comments.filter((c) => c.id !== commentId) };
    dispatch({ type: 'UPDATE_ACTIVITY', payload: updated });
    await cloud.updateComments(activityId, 'delete', { commentId });
  }

  async function pinComment(activityId: string, commentId: string) {
    const activity = state.activities.find((a) => a.id === activityId);
    if (!activity) return;
    const updated = {
      ...activity,
      comments: activity.comments.map((c) =>
        c.id === commentId ? { ...c, pinned: !c.pinned } : c,
      ),
    };
    dispatch({ type: 'UPDATE_ACTIVITY', payload: updated });
    await cloud.updateComments(activityId, 'pin', { commentId });
  }

  async function markReviewed(activityId: string, reviewerId: string, revieweeIds: string[]) {
    const activity = state.activities.find((a) => a.id === activityId);
    if (!activity) return;
    const reviewedUserIds = { ...activity.reviewedUserIds, [reviewerId]: revieweeIds };
    const updated = { ...activity, reviewedUserIds };
    dispatch({ type: 'UPDATE_ACTIVITY', payload: updated });
    await cloud.updateDoc('activities', activityId, { reviewedUserIds });
  }

  return (
    <ActivityContext.Provider value={{ ...state, refresh, createActivity, updateActivity, updateLocal, addComment, deleteComment, pinComment, markReviewed }}>
      {children}
    </ActivityContext.Provider>
  );
}

export function useActivities(): ActivityContextValue {
  const ctx = useContext(ActivityContext);
  if (!ctx) throw new Error('useActivities must be used within ActivityProvider');
  return ctx;
}
