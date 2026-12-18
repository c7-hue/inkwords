import { useRouter } from "vue-router";
import { YkMessage } from "@yike-design/ui";
import { clearStoredUser } from "../utils/auth";
import { useUserStore } from "../store/user";

// 业务码非 200 时的兜底提示（后端一般都会带 message，这里只在没带时用）
const FALLBACK_MESSAGE: Record<number, string> = {
  400: "请求参数不正确",
  401: "用户不存在",
  403: "没有操作权限",
  404: "内容不存在",
  500: "操作失败，请稍后重试",
};

export function useCode(){
  const router = useRouter()
  const userStore = useUserStore()
  // code 验证：200 通过；其余弹出后端 message 并返回 false
  const tackleCode=(e:number, message?: string)=>{
    if(e === 200){
      return true;
    }
    if(e === 300){
      // token 失效：清掉登录态回登录页
      userStore.clearUser()
      clearStoredUser()
      router.push('/login')
      YkMessage({type: 'warning', message: '登录已过期，请重新登录' })
      return false;
    }
    YkMessage({ type: 'error', message: message || FALLBACK_MESSAGE[e] || `操作失败（${e}）` })
    return false;
  }

  return{
    tackleCode
  }
}
