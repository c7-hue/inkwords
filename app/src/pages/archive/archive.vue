<template>
  <view class="page">
    <!-- 本平台实时数据 -->
    <view class="local-card">
      <view class="local-title">📊 本平台 · 实时数据</view>
      <view class="local-stats">
        <view class="l-stat"><text class="l-num">{{ local.followers }}</text><text class="l-label">粉丝</text></view>
        <view class="l-stat"><text class="l-num">{{ local.likes_favorites }}</text><text class="l-label">获赞与收藏</text></view>
        <view class="l-stat"><text class="l-num">{{ local.notes_count }}</text><text class="l-label">笔记</text></view>
      </view>
    </view>

    <!-- 趋势（已确认记录） -->
    <view v-if="confirmed.length > 0" class="card">
      <view class="card-title">获赞与收藏趋势</view>
      <view class="chart">
        <view v-for="r in confirmed.slice(-7)" :key="r.id" class="bar-col">
          <view class="bar" :style="{ height: barHeight(r) }"></view>
          <text class="bar-num">{{ r.likes_favorites }}</text>
          <text class="bar-date">{{ String(r.archive_date).slice(5, 10) }}</text>
        </view>
      </view>
    </view>

    <!-- 新增档案 -->
    <view class="card">
      <view class="card-title">登记外部平台数据</view>
      <view class="form">
        <view class="f-row">
          <text class="f-label">平台</text>
          <picker :range="platforms" :value="platformIdx" @change="platformIdx = Number($event.detail.value)">
            <view class="picker">{{ platforms[platformIdx] }} ▾</view>
          </picker>
        </view>
        <view class="f-row">
          <text class="f-label">日期</text>
          <picker mode="date" :value="form.archive_date" @change="form.archive_date = $event.detail.value">
            <view class="picker">{{ form.archive_date }} ▾</view>
          </picker>
        </view>
        <view class="f-row">
          <text class="f-label">粉丝数</text>
          <input class="f-input" type="number" v-model="form.followers" placeholder="0" />
        </view>
        <view class="f-row">
          <text class="f-label">获赞与收藏</text>
          <input class="f-input" type="number" v-model="form.likes_favorites" placeholder="0" />
        </view>
        <view class="f-row">
          <text class="f-label">笔记数</text>
          <input class="f-input" type="number" v-model="form.notes_count" placeholder="0" />
        </view>
        <view class="f-actions">
          <view class="ai-btn" @click="recognize">📷 截图识别预填</view>
          <view class="save-btn" :class="{ disabled: saving }" @click="save">保存档案</view>
        </view>
        <view class="f-note">支持上传外部平台数据截图，AI 识别预填后人工确认入库</view>
      </view>
    </view>

    <!-- 历史记录 -->
    <view class="card" v-if="list.length > 0">
      <view class="card-title">历史记录</view>
      <view v-for="r in list" :key="r.id" class="rec">
        <view class="rec-main">
          <text class="rec-platform">{{ r.platform }}</text>
          <text class="rec-date">{{ r.archive_date }}</text>
        </view>
        <view class="rec-nums">
          <text>粉丝 {{ r.followers }}</text>
          <text>赞藏 {{ r.likes_favorites }}</text>
          <text>笔记 {{ r.notes_count }}</text>
        </view>
        <view class="rec-ops">
          <text v-if="!r.confirmed" class="op confirm" @click="confirm(r)">确认</text>
          <text v-else class="op ok">已确认</text>
          <text class="op del" @click="del(r)">删除</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import { onShow } from "@dcloudio/uni-app";
import {
  archiveLocalApi, archiveListApi, archiveSaveApi, archiveConfirmApi, archiveDeleteApi,
} from "@/api";
import { baseUrl } from "@/config";
import { getToken } from "@/utils/request";

const local = ref<any>({});
const list = ref<any[]>([]);
const platforms = ["小红书", "抖音", "B站", "微博", "其他"];
const platformIdx = ref(0);
const today = new Date();
const form = ref<any>({
  archive_date: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
  followers: "",
  likes_favorites: "",
  notes_count: "",
  screenshot: "",
});
const saving = ref(false);

const confirmed = computed(() =>
  list.value.filter((r) => r.confirmed === 1).sort((a, b) => String(a.archive_date).localeCompare(String(b.archive_date)))
);

function barHeight(r: any) {
  const max = Math.max(...confirmed.value.map((x) => Number(x.likes_favorites) || 0), 1);
  return `${Math.max(8, Math.round(((Number(r.likes_favorites) || 0) / max) * 160))}rpx`;
}

async function load() {
  try {
    local.value = await archiveLocalApi({});
    const d = await archiveListApi({});
    list.value = (Array.isArray(d) ? d : d.list || []).sort((a: any, b: any) => String(b.archive_date).localeCompare(String(a.archive_date)));
  } catch { /* 已提示 */ }
}

function recognize() {
  uni.chooseImage({
    count: 1,
    success: (res) => {
      uni.showLoading({ title: "AI 识别中…", mask: true });
      uni.uploadFile({
        url: baseUrl + "/archiveRecognize",
        filePath: res.tempFilePaths[0],
        name: "file",
        header: { Authorization: `Bearer ${getToken()}` },
        success: (up) => {
          try {
            const body = JSON.parse(up.data);
            if (body.code === 200 && body.data) {
              const d = body.data;
              if (d.followers !== undefined) form.value.followers = String(d.followers ?? "");
              if (d.likes_favorites !== undefined) form.value.likes_favorites = String(d.likes_favorites ?? "");
              if (d.notes_count !== undefined) form.value.notes_count = String(d.notes_count ?? "");
              if (d.screenshot) form.value.screenshot = d.screenshot;
              uni.showToast({ title: "识别完成，请确认后保存", icon: "none" });
            } else {
              uni.showToast({ title: body.message || "识别失败，请手动填写", icon: "none" });
            }
          } catch {
            uni.showToast({ title: "识别失败，请手动填写", icon: "none" });
          }
        },
        fail: () => uni.showToast({ title: "识别失败，请手动填写", icon: "none" }),
        complete: () => uni.hideLoading(),
      });
    },
  });
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    await archiveSaveApi({
      archive_date: form.value.archive_date,
      platform: platforms[platformIdx.value],
      followers: Number(form.value.followers) || 0,
      likes_favorites: Number(form.value.likes_favorites) || 0,
      notes_count: Number(form.value.notes_count) || 0,
      screenshot: form.value.screenshot,
      confirmed: 1,
    });
    uni.showToast({ title: "已保存", icon: "success" });
    form.value.followers = "";
    form.value.likes_favorites = "";
    form.value.notes_count = "";
    form.value.screenshot = "";
    load();
  } catch { /* 已提示 */ } finally {
    saving.value = false;
  }
}

async function confirm(r: any) {
  await archiveConfirmApi({ id: r.id });
  load();
}

function del(r: any) {
  uni.showModal({
    title: "删除记录",
    content: "确定删除这条档案吗？",
    success: async (m) => {
      if (m.confirm) {
        await archiveDeleteApi({ id: r.id });
        load();
      }
    },
  });
}

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  load();
});
</script>

<style scoped>
.page { padding: 24rpx; }
.local-card { background: linear-gradient(135deg, #2b5aed, #4a73f0); border-radius: 20rpx; padding: 28rpx; margin-bottom: 24rpx; }
.local-title { color: #fff; font-size: 26rpx; font-weight: 600; }
.local-stats { display: flex; margin-top: 20rpx; }
.l-stat { flex: 1; display: flex; flex-direction: column; }
.l-num { color: #fff; font-size: 36rpx; font-weight: 700; }
.l-label { color: #c7d4fb; font-size: 20rpx; margin-top: 4rpx; }
.card { background: #fff; border-radius: 20rpx; padding: 28rpx; margin-bottom: 24rpx; }
.card-title { font-size: 28rpx; font-weight: 700; color: #1e2025; margin-bottom: 20rpx; }
.chart { display: flex; align-items: flex-end; gap: 20rpx; height: 200rpx; }
.bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
.bar { width: 40rpx; background: linear-gradient(180deg, #4a73f0, #2b5aed); border-radius: 8rpx; }
.bar-num { font-size: 18rpx; color: #1e2025; margin-top: 8rpx; }
.bar-date { font-size: 18rpx; color: #8a8f99; }
.f-row { display: flex; align-items: center; padding: 16rpx 0; border-bottom: 1rpx solid #f5f7fa; }
.f-label { width: 160rpx; font-size: 26rpx; color: #8a8f99; }
.picker { font-size: 26rpx; color: #1e2025; }
.f-input { flex: 1; font-size: 26rpx; }
.f-actions { display: flex; gap: 20rpx; margin-top: 28rpx; }
.ai-btn { flex: 1; text-align: center; background: #eaefff; color: #2b5aed; border-radius: 999rpx; padding: 18rpx 0; font-size: 26rpx; }
.save-btn { flex: 1; text-align: center; background: #2b5aed; color: #fff; border-radius: 999rpx; padding: 18rpx 0; font-size: 26rpx; }
.save-btn.disabled { opacity: 0.5; }
.f-note { font-size: 20rpx; color: #b5bac2; margin-top: 16rpx; }
.rec { display: flex; align-items: center; padding: 20rpx 0; border-bottom: 1rpx solid #f5f7fa; }
.rec-main { width: 170rpx; }
.rec-platform { font-size: 26rpx; font-weight: 600; color: #1e2025; display: block; }
.rec-date { font-size: 20rpx; color: #8a8f99; }
.rec-nums { flex: 1; display: flex; gap: 16rpx; font-size: 20rpx; color: #8a8f99; flex-wrap: wrap; }
.rec-ops { display: flex; gap: 20rpx; }
.op { font-size: 24rpx; }
.op.confirm { color: #2b5aed; }
.op.ok { color: #18a058; }
.op.del { color: #f43f5e; }
</style>
