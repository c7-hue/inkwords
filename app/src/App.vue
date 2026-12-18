<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";

onLaunch(() => {
  // 未登录直接先去登录页；各 tab 页的 onShow 里还有兜底
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
  }
});
</script>

<style>
page {
  background-color: #f6f7f9;
  color: #1f2329;
  font-size: 28rpx;
  line-height: 1.6;
}
</style>
