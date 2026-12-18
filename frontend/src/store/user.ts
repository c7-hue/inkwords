import { defineStore } from 'pinia'

export const useUserStore = defineStore('user',{
  state:()=>({
    id:-1,
    name:'',
    nickname:'',
    avatar:'',
    role:0,
    token:'',
  }),
  persist: {
    storage: localStorage,
  },
  actions: {
    setUser(user: { id?: number; name?: string; nickname?: string; avatar?: string; role?: number; token?: string }) {
      this.$patch(user)
    },
    clearUser() {
      this.$reset()
    },
  },
})
 
