<template>
  <view class="page">
    <scroll-view scroll-y class="msgs" :scroll-into-view="lastId" :scroll-with-animation="true">
      <view v-for="(m, i) in msgs" :key="m.id || i" :id="'m' + i" class="msg" :class="{ me: isMe(m) }">
        <image
          v-if="!isMe(m) && other.avatar"
          class="m-av"
          :src="fileUrl(other.avatar)"
          mode="aspectFill"
        />
        <view v-else-if="!isMe(m)" class="m-av placeholder">{{ (other.nickname || "墨")[0] }}</view>
        <view class="bubble">{{ m.content }}</view>
      </view>
      <view v-if="msgs.length === 0" class="empty">打个招呼吧～</view>
    </scroll-view>

    <view class="input-bar">
      <input
        class="input"
        v-model="input"
        placeholder="发消息…"
        maxlength="100"
        confirm-type="send"
        @confirm="send"
      />
      <button class="send" :disabled="!input.trim() || sending" @click="send">发送</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, onUnmounted } from "vue";
import { onLoad, onHide } from "@dcloudio/uni-app";
import { dmChatApi, dmSendApi } from "@/api";
import { fileUrl } from "@/config";

const otherUid = ref(0);
const other = ref<any>({});
const myUid = ref(0);
const msgs = ref<any[]>([]);
const input = ref("");
const sending = ref(false);
const lastId = ref("");
let timer: any = null;

onLoad((opts: any) => {
  otherUid.value = Number(opts?.uid || 0);
  const name = decodeURIComponent(opts?.name || "私信");
  const avatar = decodeURIComponent(opts?.avatar || "");
  other.value = { nickname: name, avatar };
  uni.setNavigationBarTitle({ title: name });
  const me = uni.getStorageSync("user");
  myUid.value = me && me.id ? me.id : 0;
  load();
  timer = setInterval(load, 5000);
});

onHide(() => clearTimer());
onUnmounted(() => clearTimer());
function clearTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function isMe(m: any) {
  return Number(m.user_id) === Number(myUid.value);
}

async function load() {
  try {
    const d = await dmChatApi({ uid: otherUid.value, pageSize: 100, nowPage: 1 });
    msgs.value = d.list || [];
    if (d.other) {
      other.value = { ...other.value, ...d.other };
      if (d.other.nickname) uni.setNavigationBarTitle({ title: d.other.nickname });
    }
    if (msgs.value.length) lastId.value = "m" + (msgs.value.length - 1);
  } catch { /* 忽略轮询错误 */ }
}

async function send() {
  const content = input.value.trim();
  if (!content || sending.value) return;
  sending.value = true;
  try {
    await dmSendApi({ toId: otherUid.value, content });
    input.value = "";
    await load();
  } catch { /* 已提示 */ } finally {
    sending.value = false;
  }
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f5f7fa;
}
.msgs {
  flex: 1;
  padding: 24rpx;
  box-sizing: border-box;
}
.msg {
  display: flex;
  margin-bottom: 28rpx;
  align-items: flex-end;
}
.msg.me {
  justify-content: flex-end;
}
.m-av {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  flex-shrink: 0;
}
.m-av.placeholder {
  background: #b6e5d1;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20rpx;
}
.bubble {
  max-width: 70%;
  padding: 20rpx 28rpx;
  border-radius: 24rpx;
  font-size: 28rpx;
  line-height: 1.6;
  word-break: break-all;
  margin-left: 16rpx;
  background: #fff;
  color: #1e2025;
  border-top-left-radius: 6rpx;
}
.msg.me .bubble {
  background: #2b5aed;
  color: #fff;
  border-top-left-radius: 24rpx;
  border-top-right-radius: 6rpx;
  margin-left: 0;
}
.empty {
  text-align: center;
  color: #8a8f99;
  font-size: 26rpx;
  padding: 200rpx 0;
}
.input-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 16rpx 24rpx;
  padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
  background: #fff;
  box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.05);
}
.input {
  flex: 1;
  background: #f5f7fa;
  border-radius: 999rpx;
  height: 72rpx;
  padding: 0 28rpx;
  font-size: 26rpx;
}
.send {
  background: #2b5aed;
  color: #fff;
  font-size: 26rpx;
  border-radius: 999rpx;
  height: 72rpx;
  line-height: 72rpx;
  padding: 0 36rpx;
  margin: 0;
}
.send[disabled] {
  opacity: 0.5;
}
</style>
