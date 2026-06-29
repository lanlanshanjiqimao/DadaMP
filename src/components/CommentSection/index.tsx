import { View, Text, Input, ScrollView } from '@tarojs/components';
import { useState, useRef } from 'react';
import { Comment } from '../../types/activity';
import { User } from '../../types/user';
import Avatar from '../Avatar';
import { formatRelativeTime } from '../../utils/formatters';
import './index.scss';

interface CommentSectionProps {
  comments: Comment[];
  isOrganizer: boolean;
  organizerId: string;
  onAddComment: (content: string, replyToCommentId?: string) => void;
  onPinComment: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  currentUserId: string;
  getUserById: (id: string) => Promise<User | null>;
  onUserPress?: (userId: string) => void;
}

export default function CommentSection({
  comments,
  isOrganizer,
  organizerId,
  onAddComment,
  onPinComment,
  onDeleteComment,
  currentUserId,
  getUserById,
  onUserPress,
}: CommentSectionProps) {
  const [inputText, setInputText] = useState('');
  const [replyTarget, setReplyTarget] = useState<{ commentId: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Comment | null>(null);
  const [userCache, setUserCache] = useState<Record<string, User>>({});

  // Resolve user info on demand
  function resolveUser(userId: string) {
    if (userCache[userId]) return userCache[userId];
    getUserById(userId).then((u) => {
      if (u) setUserCache((prev) => ({ ...prev, [userId]: u }));
    });
    return null;
  }

  // Split into top-level and replies
  const topLevel = comments.filter((c) => !c.replyToCommentId);
  const replies = comments.filter((c) => !!c.replyToCommentId);

  // Sort: pinned first, then chronological
  const sorted = [...topLevel].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  // Group replies under their parent
  function getRepliesFor(parentComment: Comment): Comment[] {
    return replies.filter(
      (r) => r.replyToCommentId === parentComment.id,
    );
  }

  function handleSend() {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onAddComment(trimmed, replyTarget?.commentId);
    setInputText('');
    setReplyTarget(null);
  }

  function handleReply(comment: Comment) {
    const u = userCache[comment.userId];
    setReplyTarget({
      commentId: comment.id,
      name: u?.name || '用户',
    });
  }

  function renderComment(comment: Comment, isReply: boolean) {
    const u = resolveUser(comment.userId);
    const replyToUser = comment.replyToCommentId
      ? (() => {
          const parent = comments.find((c) => c.id === comment.replyToCommentId);
          return parent ? resolveUser(parent.userId) : null;
        })()
      : null;

    return (
      <View key={comment.id} className={`comment-item ${comment.pinned ? 'pinned' : ''} ${isReply ? 'reply' : ''}`}>
        {comment.pinned && !isReply && (
          <Text className="comment-pin-label">📌 置顶</Text>
        )}
        <View className="comment-body">
          <View
            className="comment-avatar"
            onClick={() => onUserPress?.(comment.userId)}
          >
            <Avatar avatarUrl={u?.avatarUrl} size="sm" />
          </View>
          <View className="comment-content">
            <View className="comment-header">
              <Text
                className={`comment-name ${comment.userId === organizerId ? 'organizer' : ''}`}
                onClick={() => onUserPress?.(comment.userId)}
              >
                {u?.name || '用户'}
              </Text>
              {comment.userId === organizerId && (
                <Text className="organizer-badge">组织者</Text>
              )}
              <Text className="comment-time">{formatRelativeTime(comment.createdAt)}</Text>
            </View>
            <Text className="comment-text">
              {isReply && replyToUser ? (
                <Text>
                  <Text className="reply-tag">@{replyToUser.name || '用户'} </Text>
                  {comment.content}
                </Text>
              ) : (
                comment.content
              )}
            </Text>
            <View className="comment-actions">
              {!isReply && (
                <Text className="action-text" onClick={() => handleReply(comment)}>回复</Text>
              )}
              {isOrganizer && (
                <>
                  {!isReply && (
                    <Text className="action-text admin" onClick={() => onPinComment(comment.id)}>
                      {comment.pinned ? '取消置顶' : '置顶'}
                    </Text>
                  )}
                  <Text className="action-text admin" onClick={() => setDeleteTarget(comment)}>删除</Text>
                </>
              )}
              {!isOrganizer && comment.userId === currentUserId && (
                <Text className="action-text danger" onClick={() => setDeleteTarget(comment)}>删除</Text>
              )}
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="comment-section">
      <Text className="section-title">评论区 ({comments.length})</Text>

      {comments.length === 0 ? (
        <View className="comment-empty">
          <Text className="comment-empty-text">暂无评论，来说点什么吧</Text>
        </View>
      ) : (
        <ScrollView scrollY className="comment-scroll">
          <View className="comment-list">
            {sorted.map((parent) => (
              <View key={parent.id}>
                {renderComment(parent, false)}
                {getRepliesFor(parent).map((reply) => renderComment(reply, true))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {/* Reply bar */}
      {replyTarget && (
        <View className="reply-bar">
          <Text className="reply-bar-text">回复 {replyTarget.name}</Text>
          <Text className="reply-bar-cancel" onClick={() => setReplyTarget(null)}>取消</Text>
        </View>
      )}

      {/* Input bar */}
      <View className="comment-input-bar">
        <Input
          className="comment-input"
          value={inputText}
          onInput={(e) => setInputText(e.detail.value)}
          placeholder={replyTarget ? `回复 ${replyTarget.name}...` : '写评论...'}
          confirmType="send"
          onConfirm={handleSend}
        />
        <View
          className={`comment-send-btn ${inputText.trim() ? 'active' : ''}`}
          onClick={handleSend}
        >
          <Text className="comment-send-text">发送</Text>
        </View>
      </View>

      {/* Delete confirm modal */}
      {deleteTarget && (
        <View className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">删除评论</Text>
            <Text className="modal-text">确定要删除这条评论吗？删除后不可恢复。</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => setDeleteTarget(null)}>
                <Text className="modal-cancel-text">取消</Text>
              </View>
              <View className="modal-confirm danger" onClick={() => { onDeleteComment(deleteTarget.id); setDeleteTarget(null); }}>
                <Text className="modal-confirm-text">删除</Text>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
