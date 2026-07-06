import { View, Text, ScrollView, Image } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { useChat } from '../../contexts/ChatContext';
import { checkContent } from '../../services/cloud';
import { ActivityStatus, StatusLabels, getStatusColors, getStatusLabel } from '../../constants/status';
import { Comment } from '../../types/activity';
import Avatar from '../../components/Avatar';
import CommentSection from '../../components/CommentSection';
import * as cloud from '../../services/cloud';
import './index.scss';

export default function ActivityDetailPage() {
  const router = useRouter();
  const id = router.params.id;
  const { user, getUserById, updateProfile } = useAuth();
  const { activities, updateActivity, updateLocal, addComment, deleteComment, pinComment } = useActivities();
  const { findOrCreateDM, createGroupChat, joinGroupChat, leaveGroupChat, dissolveGroupChat } = useChat();
  const [showJoinConfirm, setShowJoinConfirm] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showKickConfirm, setShowKickConfirm] = useState(false);
  const [kickTarget, setKickTarget] = useState<{ id: string; name: string } | null>(null);
  const [memberUsers, setMemberUsers] = useState<Record<string, any>>({});

  const activity = activities.find((a) => a.id === id);

  const isOrganizer = useMemo(() => user?.id === activity?.organizerId, [user, activity]);
  const hasJoined = useMemo(() => !!activity?.memberIds?.includes(user?.id ?? ''), [user, activity]);
  const isFull = useMemo(() => (activity?.currentPeople ?? 0) >= (activity?.maxPeople ?? 0), [activity]);
  const isFavorited = useMemo(() => !!user?.favorites?.includes(activity?.id ?? ''), [user, activity]);

  const hasReviewedAll = useMemo(() => {
    if (!activity || !user) return false;
    const allParticipants = [activity.organizerId, ...activity.memberIds];
    const othersToReview = allParticipants.filter((pid) => pid !== user.id);
    if (othersToReview.length === 0) return true;
    const reviewed = activity.reviewedUserIds?.[user.id] ?? [];
    return othersToReview.every((pid) => reviewed.includes(pid));
  }, [activity, user]);
  const colors = activity ? getStatusColors(activity.status) : getStatusColors('enrolling');

  useEffect(() => {
    if (!activity && id) {
      Taro.showToast({ title: '活动不存在', icon: 'none' });
      setTimeout(() => Taro.navigateBack(), 1500);
    }
  }, [activity, id]);

  useEffect(() => {
    if (!activity?.memberIds?.length) return;
    Promise.all(
      activity.memberIds.map(async (mid) => {
        const u = await getUserById(mid);
        return [mid, u] as const;
      }),
    ).then((entries) => {
      const map: Record<string, any> = {};
      entries.forEach(([k, v]) => { if (v) map[k] = v; });
      setMemberUsers(map);
    });
  }, [activity?.memberIds]);

  const [joining, setJoining] = useState(false);

  async function handleJoin() {
    if (!user || !activity || joining) return;
    if (hasJoined) return;
    if (activity.removedMemberIds?.includes(user.id)) {
      Taro.showToast({ title: '不可加入被移除的活动', icon: 'none' });
      return;
    }
    if (activity.status === ActivityStatus.COMPLETED || activity.status === ActivityStatus.CANCELLED || isFull) {
      Taro.showToast({ title: '无法加入', icon: 'none' });
      return;
    }
    setJoining(true);
    setShowJoinConfirm(false);
    const updated = {
      ...activity,
      currentPeople: activity.currentPeople + 1,
      memberIds: [...activity.memberIds, user.id],
    };
    updateLocal(updated);
    Taro.showToast({ title: '已加入活动群聊', icon: 'success' });
    try {
      const ok = await cloud.joinActivity(activity.id, user.id);
      if (!ok) {
        updateLocal(activity);
        Taro.showToast({ title: '加入失败，请重试', icon: 'none' });
        return;
      }
      joinGroupChat(activity.id, user.id, user.name);
    } finally {
      setJoining(false);
    }
  }

  async function handleLeave() {
    if (!user || !activity) return;
    if (!hasJoined) return;
    setShowLeaveConfirm(false);
    const updated = {
      ...activity,
      currentPeople: Math.max(1, activity.currentPeople - 1),
      memberIds: activity.memberIds.filter((m) => m !== user.id),
    };
    updateLocal(updated);
    Taro.showToast({ title: '已退出', icon: 'none' });
    const ok = await cloud.leaveActivity(activity.id, user.id);
    if (!ok) {
      updateLocal(activity);
      Taro.showToast({ title: '退出失败，请重试', icon: 'none' });
      return;
    }
    leaveGroupChat(activity.id, user.id, user.name).catch(() => {});
  }

  async function handleKick() {
    if (!activity || !kickTarget) return;
    setShowKickConfirm(false);
    const updated = {
      ...activity,
      currentPeople: Math.max(1, activity.currentPeople - 1),
      memberIds: activity.memberIds.filter((m) => m !== kickTarget.id),
      removedMemberIds: [...(activity.removedMemberIds ?? []), kickTarget.id],
    };
    updateLocal(updated);
    Taro.showToast({ title: '已移除', icon: 'none' });
    try {
      await cloud.updateDoc('activities', activity.id, {
        currentPeople: updated.currentPeople,
        memberIds: updated.memberIds,
        removedMemberIds: updated.removedMemberIds,
      });
      leaveGroupChat(activity.id, kickTarget.id, kickTarget.name).catch(() => {});
    } catch {
      updateLocal(activity);
      Taro.showToast({ title: '移除失败，请重试', icon: 'none' });
    }
    setKickTarget(null);
  }

  async function handleStatusChange(newStatus: ActivityStatus) {
    if (!activity) return;
    updateActivity({ ...activity, status: newStatus });
    Taro.showToast({ title: '状态已更新', icon: 'success' });

    if (newStatus === ActivityStatus.COMPLETED) {
      dissolveGroupChat(activity.id, '活动已完成');
    } else if (newStatus === ActivityStatus.CANCELLED) {
      dissolveGroupChat(activity.id, '活动已取消');
    }
  }

  async function handleDM() {
    if (!activity || !user) return;
    const organizer = await getUserById(activity.organizerId);
    if (!organizer) {
      Taro.showToast({ title: '用户信息获取失败', icon: 'none' });
      return;
    }
    const conv = await findOrCreateDM(user.id, organizer);
    if (conv) {
      Taro.navigateTo({ url: `/pages/chat/index?id=${conv.id}` });
    }
  }

  async function handleGroupChat() {
    if (!activity || !user) return;
    await createGroupChat(activity.id, activity.title, activity.emoji, activity.organizerId);
    Taro.navigateTo({ url: `/pages/chat/index?id=group_${activity.id}` });
  }

  async function handleToggleFavorite() {
    if (!user || !activity) return;
    const current = user.favorites ?? [];
    const updated = isFavorited
      ? current.filter((fid) => fid !== activity.id)
      : [...current, activity.id];
    updateProfile({ favorites: updated });
    Taro.showToast({ title: isFavorited ? '已取消收藏' : '已收藏', icon: 'none' });
  }

  async function handleAddComment(content: string, replyToCommentId?: string) {
    if (!user || !activity) return;
    if (!(await checkContent(content, 2))) return;
    const newComment: Comment = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId: user.id,
      content,
      createdAt: new Date().toISOString(),
      pinned: false,
      ...(replyToCommentId ? { replyToCommentId } : {}),
    };
    addComment(activity.id, newComment);
  }

  async function handleDeleteComment(commentId: string) {
    if (!activity) return;
    deleteComment(activity.id, commentId);
  }

  async function handlePinComment(commentId: string) {
    if (!activity) return;
    pinComment(activity.id, commentId);
  }

  if (!activity) return null;

  return (
    <View className="detail-page">
      <View className="detail-scroll">
        {/* Hero */}
        <View className="hero">
          <Text className="hero-emoji">{activity.emoji}</Text>
          <View className="hero-right">
            <View className="hero-status" style={{ backgroundColor: colors.bg }}>
              <Text style={{ color: colors.text, fontSize: '22px' }}>
                {getStatusLabel(activity.status)}
              </Text>
            </View>
            {user && (
              <View className="fav-btn" onClick={handleToggleFavorite}>
                <Text className="fav-icon">{isFavorited ? '❤️' : '🤍'}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Title & Info */}
        <View className="info-card">
          <Text className="info-title">{activity.title}</Text>

          {/* Tags */}
          {activity.tags && activity.tags.length > 0 && (
            <View className="info-tags">
              {activity.tags.map((tag, i) => (
                <View key={i} className={`info-tag ${i < 2 ? 'primary' : 'green'}`}>
                  <Text className={`info-tag-text ${i < 2 ? 'primary' : 'green'}`}>{tag}</Text>
                </View>
              ))}
            </View>
          )}

          <View className="info-row">
            <Text className="info-label">📅 活动日期</Text>
            <Text className="info-value">{activity.date} {activity.time}</Text>
          </View>
          <View className="info-row">
            <Text className="info-label">📍 地点</Text>
            <Text className="info-value">{activity.location}</Text>
          </View>
          <View className="info-row">
            <Text className="info-label">👥 人数</Text>
            <Text className="info-value">{activity.currentPeople}/{activity.maxPeople}</Text>
          </View>
          <View className="info-row">
            <Text className="info-label">💰 费用</Text>
            <Text className="info-value">{activity.cost}</Text>
          </View>
          <View className="info-row">
            <Text className="info-label">📋 要求</Text>
            <Text className="info-value">{activity.requirements || '无'}</Text>
          </View>
          <View className="info-row">
            <Text className="info-label">🕐 发布日期</Text>
            <Text className="info-value">{formatCreatedDate(activity.createdAt)}</Text>
          </View>
        </View>

        {/* Description */}
        {(activity.description || (activity.images && activity.images.length > 0)) && (
          <View className="desc-card">
            <Text className="desc-title">活动详情</Text>
            {activity.description && <Text className="desc-text">{activity.description}</Text>}
            {activity.images && activity.images.length > 0 && (
              <View className="detail-images">
                <ScrollView scrollX className="detail-images-scroll">
                  {activity.images.map((fileID, idx) => (
                    <Image
                      key={fileID}
                      className="detail-image"
                      src={fileID}
                      mode="aspectFill"
                      onClick={() => {
                        Taro.previewImage({ current: fileID, urls: activity.images! });
                      }}
                    />
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
        )}

        {/* Organizer */}
        {(() => {
          const orgUser = memberUsers[activity.organizerId];
          return (
            <View className="organizer-card">
              <View
                className="organizer-main"
                onClick={() => {
                  if (activity.organizerId === user?.id) {
                    Taro.switchTab({ url: '/pages/profile/index' });
                  } else {
                    Taro.navigateTo({ url: `/pages/user/index?id=${activity.organizerId}` });
                  }
                }}
              >
                <Avatar avatarUrl={orgUser?.avatarUrl} size="md" />
                <View className="organizer-info">
                  <Text className="organizer-name">{orgUser?.name || '组织者'}</Text>
                  <View className="organizer-stats">
                    <Text className="organizer-stat">⭐ {orgUser?.rating ?? 5}</Text>
                    <Text className="organizer-stat">🎯 已完成{orgUser?.activityCount ?? 0}次</Text>
                  </View>
                </View>
                <View className="organizer-badge">
                  <Text className="organizer-badge-text">组织者</Text>
                </View>
              </View>
            </View>
          );
        })()}

        {/* Participants */}
        {(() => {
          const participants = (activity.memberIds || []).filter((id) => id !== activity.organizerId);
          if (participants.length === 0) return null;
          return (
            <View className="members-card">
              <Text className="members-title">搭子们 ({participants.length})</Text>
              <View className="members-grid">
                {participants.map((memberId) => {
                  const mu = memberUsers[memberId];
                  return (
                    <View
                      key={memberId}
                      className="member-avatar"
                      onClick={() => {
                        if (memberId === user?.id) {
                          Taro.switchTab({ url: '/pages/profile/index' });
                        } else {
                          Taro.navigateTo({ url: `/pages/user/index?id=${memberId}` });
                        }
                      }}
                      onLongPress={() => {
                        if (isOrganizer) {
                          const mu = memberUsers[memberId];
                          setKickTarget({ id: memberId, name: mu?.name || '该成员' });
                          setShowKickConfirm(true);
                        }
                      }}
                    >
                      <Avatar avatarUrl={mu?.avatarUrl} size="sm" />
                      <Text className="member-name">{mu?.name || '成员'}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })()}

        {/* Review banner for completed activities */}
        {activity.status === ActivityStatus.COMPLETED && (hasJoined || isOrganizer) && !hasReviewedAll && (
          <View
            className="review-banner"
            onClick={() => Taro.navigateTo({ url: `/pages/activity-review/index?id=${activity.id}` })}
          >
            <Text className="review-banner-emoji">⭐</Text>
            <View className="review-banner-info">
              <Text className="review-banner-title">评价搭子</Text>
              <Text className="review-banner-subtitle">活动已结束，快来评价你的搭子吧</Text>
            </View>
            <Text className="review-banner-arrow">›</Text>
          </View>
        )}

        {/* Organizer actions */}
        {isOrganizer && activity.status !== ActivityStatus.COMPLETED && activity.status !== ActivityStatus.CANCELLED && (
          <View className="organizer-actions">
            <Text className="section-title">管理活动</Text>
            <View className="action-row">
              <View className="action-btn outline" onClick={() => {
                Taro.setStorageSync('editActivityId', activity.id);
                Taro.switchTab({ url: '/pages/activity-create/index' });
              }}>
                <Text className="action-btn-text outline">编辑活动</Text>
              </View>
              {(activity.status === ActivityStatus.ENROLLING || activity.status === ActivityStatus.FULL) && (
                <View className="action-btn" onClick={() => handleStatusChange(ActivityStatus.GROUPED)}>
                  <Text className="action-btn-text">确认成团</Text>
                </View>
              )}
              <View className="action-btn" onClick={() => handleStatusChange(ActivityStatus.COMPLETED)}>
                <Text className="action-btn-text">完成活动</Text>
              </View>
              <View className="action-btn outline" onClick={() => setShowCancelConfirm(true)}>
                <Text className="action-btn-text outline">取消活动</Text>
              </View>
            </View>
          </View>
        )}

        {/* Comments */}
        <CommentSection
          comments={activity.comments || []}
          isOrganizer={isOrganizer}
          organizerId={activity.organizerId}
          onAddComment={handleAddComment}
          onPinComment={handlePinComment}
          onDeleteComment={handleDeleteComment}
          currentUserId={user?.id ?? ''}
          getUserById={getUserById}
          onUserPress={(userId) => {
            if (userId === user?.id) {
              Taro.switchTab({ url: '/pages/profile/index' });
            } else {
              Taro.navigateTo({ url: `/pages/user/index?id=${userId}` });
            }
          }}
        />
      </View>

      {/* Bottom bar */}
      <View className="bottom-bar">
        {(activity.status === ActivityStatus.COMPLETED || activity.status === ActivityStatus.CANCELLED) ? (
          (hasJoined || isOrganizer) && activity.status === ActivityStatus.COMPLETED ? (
            <View className="btn-row">
              {!hasReviewedAll ? (
                <View
                  className="btn-primary review-btn"
                  onClick={() => Taro.navigateTo({ url: `/pages/activity-review/index?id=${activity.id}` })}
                >
                  <Text className="btn-primary-text">⭐ 评价搭子</Text>
                </View>
              ) : (
                <View className="btn-primary disabled">
                  <Text className="btn-primary-text">已评价</Text>
                </View>
              )}
            </View>
          ) : (
            <View className="btn-row">
              <View className="btn-primary disabled">
                <Text className="btn-primary-text">
                  {activity.status === ActivityStatus.CANCELLED ? '活动已取消' : '活动已结束'}
                </Text>
              </View>
            </View>
          )
        ) : !isOrganizer ? (
          <>
            {hasJoined ? (
              <View className="btn-row">
                <View className="btn-secondary" onClick={() => setShowLeaveConfirm(true)}>
                  <Text className="btn-secondary-text">退出</Text>
                </View>
                <View className="btn-primary" onClick={handleGroupChat}>
                  <Text className="btn-primary-text">群聊</Text>
                </View>
              </View>
            ) : (
              <View className="btn-row">
                <View className="btn-secondary" onClick={handleDM}>
                  <Text className="btn-secondary-text">私信</Text>
                </View>
                {isFull ? (
                  <View className="btn-primary disabled">
                    <Text className="btn-primary-text">已满员</Text>
                  </View>
                ) : (
                  <View className="btn-primary" onClick={() => setShowJoinConfirm(true)}>
                    <Text className="btn-primary-text">我要加入</Text>
                  </View>
                )}
              </View>
            )}
          </>
        ) : (
          <View className="btn-row">
            <View className="btn-primary" onClick={handleGroupChat}>
              <Text className="btn-primary-text">群聊</Text>
            </View>
          </View>
        )}
      </View>

      {/* Join confirm */}
      {showJoinConfirm && (
        <View className="modal-overlay" onClick={() => setShowJoinConfirm(false)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">确认加入</Text>
            <Text className="modal-text">确定要加入「{activity.title}」吗？</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => setShowJoinConfirm(false)}>
                <Text className="modal-cancel-text">取消</Text>
              </View>
              <View className="modal-confirm" onClick={handleJoin}>
                <Text className="modal-confirm-text">加入</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Leave confirm */}
      {showLeaveConfirm && (
        <View className="modal-overlay" onClick={() => setShowLeaveConfirm(false)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">确认退出</Text>
            <Text className="modal-text">确定要退出「{activity.title}」吗？</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => setShowLeaveConfirm(false)}>
                <Text className="modal-cancel-text">取消</Text>
              </View>
              <View className="modal-confirm danger" onClick={handleLeave}>
                <Text className="modal-confirm-text">退出</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Cancel activity confirm */}
      {showCancelConfirm && (
        <View className="modal-overlay" onClick={() => setShowCancelConfirm(false)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">取消活动</Text>
            <Text className="modal-text">确定要取消「{activity.title}」吗？取消后群聊将解散，此操作不可恢复。</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => setShowCancelConfirm(false)}>
                <Text className="modal-cancel-text">再想想</Text>
              </View>
              <View className="modal-confirm danger" onClick={() => { setShowCancelConfirm(false); handleStatusChange(ActivityStatus.CANCELLED); }}>
                <Text className="modal-confirm-text">取消活动</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Kick member confirm */}
      {showKickConfirm && kickTarget && (
        <View className="modal-overlay" onClick={() => { setShowKickConfirm(false); setKickTarget(null); }}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">移除成员</Text>
            <Text className="modal-text">确定要将「{kickTarget.name}」移出活动吗？移除后该成员将无法再加入此活动。</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => { setShowKickConfirm(false); setKickTarget(null); }}>
                <Text className="modal-cancel-text">取消</Text>
              </View>
              <View className="modal-confirm danger" onClick={handleKick}>
                <Text className="modal-confirm-text">移除</Text>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function formatCreatedDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
