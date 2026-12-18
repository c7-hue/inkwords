<template>
  <view class="page">
    <scroll-view
      scroll-y
      class="msgs"
      :scroll-into-view="lastId"
      :scroll-with-animation="true"
    >
      <view
        v-for="(m, i) in messages"
        :key="i"
        :id="'m' + i"
        class="msg"
        :class="m.role"
      >
        <view class="bubble">{{
          m.content || (streaming && i === messages.length - 1 ? "思考中…" : "")
        }}</view>
      </view>
    </scroll-view>

    <view class="input-bar">
      <input
        class="input"
        v-model="input"
        placeholder="比如：帮我想三个美食笔记标题"
        :disabled="streaming"
        confirm-type="send"
        @confirm="send"
      />
      <button class="send" :disabled="streaming || !input.trim()" @click="send">
        发送
      </button>
    </view>

    <!-- renderjs 触发器（不可见）：req 变化时调用 renderjs 模块 sse 的 start 方法 -->
    <view :req="req" @change:req="sse.start" class="hidden"></view>
  </view>
</template>

<!-- 逻辑层：负责界面状态和消息列表。用 Options API 是因为 renderjs 的
     callMethod 按方法名回调组件实例方法，Options API 最稳妥 -->
<script lang="ts">
import { baseUrl } from "@/config";
import { getToken } from "@/utils/request";

export default {
  data() {
    return {
      input: "",
      messages: [
        {
          role: "assistant",
          content:
            "你好呀，我是墨语 AI 助手。可以帮你起标题、写大纲、润色正文，也可以回答和平台笔记有关的问题～",
        },
      ] as { role: string; content: string }[],
      streaming: false,
      req: null as any,
      lastId: "",
    };
  },
  onShow() {
    if (!uni.getStorageSync("token")) {
      uni.reLaunch({ url: "/pages/login/login" });
    }
  },
  methods: {
    send() {
      const text = this.input.trim();
      if (!text || this.streaming) return;
      this.messages.push({ role: "user", content: text });
      this.messages.push({ role: "assistant", content: "" });
      this.input = "";
      this.streaming = true;
      const payload = {
        ts: Date.now(),
        url: baseUrl + "/ai/chat-stream",
        token: getToken(),
        body: {
          message: text,
          // 上下文不含刚发的这句（后端会单独带上），也不含占位的空 assistant 消息
          context: this.messages
            .slice(-8, -2)
            .map((m) => ({ role: m.role, content: m.content })),
          rag: true,
        },
      };
      // #ifdef H5
      // H5 的逻辑层就运行在浏览器里，可以直接流式 fetch，不需要 renderjs
      this.streamFetch(payload);
      // #endif
      // #ifdef APP-PLUS
      // App 的逻辑层是独立 JSCore，没有 ReadableStream，交给 webview（renderjs）执行。
      // 必须 JSON.stringify：renderjs 的 prop 会序列化成 DOM 属性，对象会变成 "[object Object]"
      this.req = JSON.stringify(payload);
      // #endif
    },
    // #ifdef H5
    // 与 renderjs 里的 start 是同一段逻辑，跑在 H5 逻辑层
    async streamFetch(req: any) {
      try {
        const response = await fetch(req.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(req.token ? { Authorization: "Bearer " + req.token } : {}),
          },
          body: JSON.stringify(req.body),
        });
        if (!response.ok || !response.body) throw new Error("stream failed");
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";
          for (const event of events) {
            const line = event.split("\n").find((l) => l.startsWith("data:"));
            if (!line) continue;
            let data: any = null;
            try {
              data = JSON.parse(line.replace(/^data:\s*/, ""));
            } catch (e) {
              continue;
            }
            if (data.error) {
              this.onDone({ error: data.error });
              return;
            }
            if (data.content) {
              this.onDelta({ content: data.content });
            }
          }
        }
        this.onDone({});
      } catch (e) {
        this.onDone({ error: "AI 服务暂时不可用，请稍后再试。" });
      }
    },
    // #endif
    // 下面两个方法给 renderjs 通过 $ownerInstance.callMethod 回调
    onDelta(payload: any) {
      const last = this.messages[this.messages.length - 1] as any;
      last.content += payload.content;
      this.lastId = "m" + (this.messages.length - 1);
    },
    onDone(payload: any) {
      this.streaming = false;
      if (payload && payload.error) {
        const last = this.messages[this.messages.length - 1] as any;
        last.content = payload.error;
      }
    },
  },
};
</script>

<!-- 视图层（renderjs）：只在 App 端使用（逻辑层是独立 JSCore，没有 ReadableStream，
     需要把流式请求交给 App 的 webview 环境执行；H5 端逻辑层本身就是浏览器，
     已在上面用条件编译直接 fetch，不走这里）。
     后端 /ai/chat-stream 是 SSE 接口（text/event-stream，每条 data: {...}\n\n），
     这里用 fetch + ReadableStream 边下载边解析，收到一段就立刻渲染一段——
     豆包、ChatGPT 等 App 的「打字机」效果是同一种思路：
     原生 App 里用 OkHttp / NSURLSession 流式读响应体，我们在 webview 里用 fetch 读。
     与网页端 frontend/src/api/ai.ts 的 streamChatWithAI 是同一套协议，后端零改动。
     （如果要发布到微信小程序：小程序没有 ReadableStream，需改用
       uni.request({ enableChunked: true }) + onChunkReceived 自行解码 ArrayBuffer。） -->
<script module="sse" lang="renderjs">
export default {
  methods: {
    async start(reqStr) {
      if (!reqStr) return;
      let req = null;
      try {
        req = JSON.parse(reqStr);
      } catch (e) {
        return;
      }
      if (!req || !req.url) return;
      try {
        const response = await fetch(req.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(req.token ? { Authorization: "Bearer " + req.token } : {}),
          },
          body: JSON.stringify(req.body),
        });
        if (!response.ok || !response.body) throw new Error("stream failed");
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";
          for (const event of events) {
            const line = event.split("\n").find((l) => l.startsWith("data:"));
            if (!line) continue;
            let data = null;
            try {
              data = JSON.parse(line.replace(/^data:\s*/, ""));
            } catch (e) {
              continue;
            }
            if (data.error) {
              this.$ownerInstance.callMethod("onDone", { error: data.error });
              return;
            }
            if (data.content) {
              this.$ownerInstance.callMethod("onDelta", { content: data.content });
            }
          }
        }
        this.$ownerInstance.callMethod("onDone", {});
      } catch (e) {
        this.$ownerInstance.callMethod("onDone", {
          error: "AI 服务暂时不可用，请稍后再试。",
        });
      }
    },
  },
};
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  height: 100vh;
}
.msgs {
  flex: 1;
  padding: 24rpx;
  box-sizing: border-box;
}
.msg {
  display: flex;
  margin-bottom: 24rpx;
}
.msg.user {
  justify-content: flex-end;
}
.bubble {
  max-width: 78%;
  padding: 20rpx 28rpx;
  border-radius: 20rpx;
  font-size: 28rpx;
  line-height: 1.7;
  word-break: break-all;
  white-space: pre-wrap;
}
.msg.assistant .bubble {
  background: #fff;
  border-top-left-radius: 4rpx;
}
.msg.user .bubble {
  background: #3b63f3;
  color: #fff;
  border-top-right-radius: 4rpx;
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
  background: #f6f7f9;
  border-radius: 999rpx;
  height: 72rpx;
  padding: 0 28rpx;
  font-size: 26rpx;
}
.send {
  background: #3b63f3;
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
.hidden {
  display: none;
}
</style>
