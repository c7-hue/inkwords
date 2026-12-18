import { baseUrl } from "@/config";

export interface ApiResponse<T = any> {
  code: number;
  data: T;
  message?: string;
}

export const getToken = (): string => uni.getStorageSync("token") || "";
export const setToken = (t: string) => uni.setStorageSync("token", t);
export const clearAuth = () => {
  uni.removeStorageSync("token");
  uni.removeStorageSync("user");
};

// 统一 POST 封装：自动带 token、统一处理 code !== 200 的提示
export function post<T = any>(path: string, data: object = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    uni.request({
      url: baseUrl + path,
      method: "POST",
      timeout: 30000,
      header: {
        "Content-Type": "application/json",
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      data,
      success: (res) => {
        const body = res.data as ApiResponse<T>;
        if (res.statusCode === 200 && body && body.code === 200) {
          resolve(body.data);
          return;
        }
        // token 失效：清登录态回登录页
        if (res.statusCode === 401 || (body && body.code === 401)) {
          clearAuth();
          uni.reLaunch({ url: "/pages/login/login" });
        }
        const msg = (body && body.message) || `请求失败（${res.statusCode}）`;
        uni.showToast({ title: msg, icon: "none" });
        reject(new Error(msg));
      },
      fail: (err) => {
        uni.showToast({
          title: "网络连接失败，请确认后端已启动",
          icon: "none",
        });
        reject(err);
      },
    });
  });
}
