<template>
  <view class="page">
    <!-- 作者栏 -->
    <view class="author-row">
      <view class="author-left" @click="goOther">
        <image v-if="note.avatar" class="avatar" :src="fileUrl(note.avatar)" mode="aspectFill" />
        <view v-else class="avatar placeholder">{{ (note.nickname || "墨")[0] }}</view>
        <view class="author-info">
          <view class="nick">{{ note.nickname || "匿名" }}</view>
          <view class="time">{{ shortTime(note.moment) }} · {{ note.views }} 阅读</view>
        </view>
      </view>
      <view
        v-if="!note.is_owner"
        class="follow-btn"
        :class="{ active: note.following }"
        @click="toggleFollow"
      >
        {{ note.following ? "已关注" : "+ 关注" }}
      </view>
    </view>

    <!-- 封面大图 -->
    <image v-if="note.cover" class="cover" :src="fileUrl(note.cover)" mode="aspectFill" />

    <view class="body">
      <!-- 标题与正文 -->
      <view class="title">{{ note.title }}</view>
      <view class="meta">{{ note.nickname }} · {{ note.moment }}</view>
      <rich-text class="content" :nodes="contentHtml"></rich-text>

      <!-- 话题 -->
      <view v-if="note.label && note.label.length" class="labels">
        <text v-for="l in note.label" :key="l" class="label"># {{ l }}</text>
      </view>

      <!-- 评论区 -->
      <view class="comment-section">
        <view class="section-title">评论 {{ note.comment_count || 0 }}</view>
        <view v-for="c in comments" :key="c.id" class="comment">
          <image v-if="c.avatar" class="c-avatar" :src="fileUrl(c.avatar)" mode="aspectFill" />
          <view v-else class="c-avatar placeholder">{{ (c.user_name || "墨")[0] }}</view>
          <view class="c-body">
            <view class="c-nick">{{ c.user_name || "匿名" }}</view>
            <view class="c-content" @click="replyTo(c)">{{ c.content }}</view>
            <view class="c-time">{{ c.moment }}</view>
            <view v-for="r in c.replies || []" :key="r.id" class="reply">
              <text class="r-nick">{{ r.user_name || "匿名" }}：</text>{{ r.content }}
            </view>
          </view>
        </view>
        <view v-if="comments.length === 0" class="empty">还没有评论，来抢沙发～</view>
      </view>
    </view>

    <!-- 底部操作栏 -->
    <view class="bottom-bar">
      <input
        class="comment-input"
        v-model="commentText"
        :placeholder="replyTarget ? `回复 ${replyTarget.user_name}…` : '说点什么…'"
        maxlength="100"
        confirm-type="send"
        @confirm="sendComment"
      />
      <view class="action" :class="{ active: note.praised }" @click="togglePraise">
        ♥ {{ note.praise_count || 0 }}
      </view>
      <view class="action" :class="{ active: note.faved }" @click="toggleFav">
        {{ note.faved ? "★ 已收藏" : "☆ 收藏" }}
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import {
  noteApi, praiseApi, favApi, followApi, commentListApi, commentPostApi,
} from "@/api";
import { fileUrl, richTextUrl } from "@/config";

const noteId = ref(0);
const note = ref<any>({ label: [] });
const comments = ref<any[]>([]);
const commentText = ref("");
const replyTarget = ref<any>(null);
const contentHtml = computed(() => richTextUrl(note.value.content));

onLoad((opts: any) => {
  noteId.value = Number(opts?.id || 0);
  load();
});

function shortTime(t: string) {
  return t ? String(t).slice(0, 16) : "";
}

async function load() {
  note.value = await noteApi({ id: noteId.value });
  uni.setNavigationBarTitle({ title: note.value.title || "笔记详情" });
  const c = await commentListApi({ articleId: noteId.value });
  comments.value = c.list || [];
}

async function togglePraise() {
  const r = await praiseApi({ articleId: noteId.value });
  note.value.praised = r.praised;
  note.value.praise_count = r.count;
}

async function toggleFav() {
  const r = await favApi({ articleId: noteId.value });
  note.value.faved = r.faved;
  uni.showToast({ title: r.faved ? "已收藏" : "已取消收藏", icon: "none" });
}

async function toggleFollow() {
  await followApi({ followingId: note.value.author_id });
  note.value.following = !note.value.following;
  uni.showToast({ title: note.value.following ? "已关注" : "已取消关注", icon: "none" });
}

function replyTo(c: any) {
  replyTarget.value = c;
}

async function sendComment() {
  const content = commentText.value.trim();
  if (!content) return;
  await commentPostApi({
    articleId: noteId.value,
    content,
    parentId: replyTarget.value ? replyTarget.value.id : null,
  });
  commentText.value = "";
  replyTarget.value = null;
  uni.showToast({ title: "评论成功", icon: "success" });
  const c = await commentListApi({ articleId: noteId.value });
  comments.value = c.list || [];
  note.value.comment_count = (note.value.comment_count || 0) + 1;
}

function goOther() {
  if (note.value.author_id) {
    uni.navigateTo({ url: `/pages/other/other?uid=${note.value.author_id}` });
  }
}
</script>

<style scoped>
.page {
  padding-bottom: 140rpx;
  background: #fff;
  min-height: 100vh;
}
.author-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 24rpx;
}
.author-left {
  display: flex;
  align-items: center;
}
.avatar {
  width: 64rpx;
  height: 64rpx;
  border-radius: 50%;
}
.avatar.placeholder {
  background: #b6c2f5;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
}
.author-info {
  margin-left: 16rpx;
}
.nick {
  font-size: 28rpx;
  font-weight: 600;
  color: #1e2025;
}
.time {
  font-size: 20rpx;
  color: #8a8f99;
  margin-top: 2rpx;
}
.follow-btn {
  padding: 10rpx 32rpx;
  border-radius: 999rpx;
  background: #2b5aed;
  color: #fff;
  font-size: 24rpx;
}
.follow-btn.active {
  background: #eef0f5;
  color: #8a8f99;
}
.cover {
  width: 100%;
  height: 500rpx;
  display: block;
}
.body {
  padding: 32rpx 24rpx 0;
}
.title {
  font-size: 36rpx;
  font-weight: 700;
  line-height: 1.4;
  color: #1e2025;
}
.meta {
  font-size: 22rpx;
  color: #8a8f99;
  margin-top: 12rpx;
}
.content {
  display: block;
  font-size: 28rpx;
  line-height: 1.8;
  color: #333;
  margin-top: 24rpx;
  word-break: break-all;
}
.labels {
  margin-top: 28rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}
.label {
  color: #2b5aed;
  font-size: 24rpx;
  background: #eaefff;
  padding: 8rpx 24rpx;
  border-radius: 999rpx;
}
.comment-section {
  margin-top: 40rpx;
  border-top: 1rpx solid #eef0f4;
  padding-top: 24rpx;
}
.section-title {
  font-size: 30rpx;
  font-weight: 700;
  margin-bottom: 20rpx;
  color: #1e2025;
}
.comment {
  display: flex;
  margin-bottom: 32rpx;
}
.c-avatar {
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  flex-shrink: 0;
}
.c-avatar.placeholder {
  background: #b6c2f5;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
}
.c-body {
  margin-left: 16rpx;
  flex: 1;
}
.c-nick {
  font-size: 22rpx;
  color: #8a8f99;
}
.c-content {
  font-size: 26rpx;
  margin-top: 6rpx;
  color: #1e2025;
}
.c-time {
  font-size: 20rpx;
  color: #b5bac2;
  margin-top: 6rpx;
}
.reply {
  background: #f5f7fa;
  border-radius: 12rpx;
  padding: 14rpx 18rpx;
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #1e2025;
}
.r-nick {
  color: #2b5aed;
}
.empty {
  text-align: center;
  color: #8a8f99;
  font-size: 26rpx;
  padding: 60rpx 0;
}
.bottom-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  background: #fff;
  display: flex;
  align-items: center;
  padding: 16rpx 24rpx;
  padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
  box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.05);
}
.comment-input {
  flex: 1;
  background: #f5f7fa;
  border-radius: 999rpx;
  height: 64rpx;
  padding: 0 28rpx;
  font-size: 26rpx;
}
.action {
  margin-left: 28rpx;
  font-size: 26rpx;
  color: #8a8f99;
  white-space: nowrap;
}
.action.active {
  color: #2b5aed;
}
</style>
