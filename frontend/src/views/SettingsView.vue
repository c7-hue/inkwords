<template>
  <div class="settings-view">
    <div class="settings-card">
      <p class="settings-card__title">账号设置</p>

      <!-- 头像 -->
      <div class="avatar-row">
        <yk-avatar v-if="avatarUrl" :img-url="avatarUrl" :size="72"></yk-avatar>
        <yk-avatar v-else :size="72">{{ (form.nickname || '友')[0] }}</yk-avatar>
        <div class="avatar-row__ops">
          <label class="avatar-btn">
            更换头像
            <input type="file" accept="image/*" style="display:none" @change="chooseAvatar" />
          </label>
          <p class="avatar-row__hint">点击选择图片，裁剪后生效，不超过 2M</p>
        </div>
      </div>

      <!-- 昵称 / 简介 -->
      <div class="field">
        <label class="field__label">昵称</label>
        <input class="field__input" v-model="form.nickname" placeholder="请输入昵称" maxlength="20" />
      </div>
      <div class="field">
        <label class="field__label">个人简介</label>
        <textarea class="field__input field__textarea" v-model="form.bio" placeholder="介绍一下自己（200 字以内）" maxlength="200"></textarea>
      </div>

      <div class="divider"></div>

      <!-- 修改密码 -->
      <p class="settings-card__subtitle">修改密码</p>
      <div class="field">
        <label class="field__label">原密码</label>
        <input class="field__input" type="password" v-model="psw.oldPsw" placeholder="请输入原密码" autocomplete="current-password" />
      </div>
      <div class="field">
        <label class="field__label">新密码</label>
        <input class="field__input" type="password" v-model="psw.newPsw" placeholder="请输入新密码（不少于 6 位）" autocomplete="new-password" />
      </div>
      <div class="field">
        <label class="field__label">确认新密码</label>
        <input class="field__input" type="password" v-model="psw.confirmPsw" placeholder="请再次输入新密码" autocomplete="new-password" />
      </div>

      <button class="save-btn" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存修改' }}</button>
    </div>

    <!-- 头像裁剪弹窗 -->
    <AvatarCropper ref="cropperRef" @cropped="onCropped" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { baseUrl } from '@/utils/env'
import { getUserInfoApi, updateUserInfoApi, changePasswordApi } from '@/api/index'
import { useUserStore } from '@/store/user'
import AvatarCropper from '@/components/settings/AvatarCropper.vue'

// 账号设置（15 画板）：单栏表单卡（资料 + 修改密码）
const userStore = useUserStore()

const form = ref({ nickname: '', bio: '', avatar: '' })
const avatarUrl = ref('')
const psw = ref({ oldPsw: '', newPsw: '', confirmPsw: '' })
const saving = ref(false)
const cropperRef = ref<InstanceType<typeof AvatarCropper>>()

const loadInfo = () => {
  getUserInfoApi({ token: userStore.token }).then((res: any) => {
    if (res && res.code === 200) {
      form.value = { nickname: res.data.nickname || '', bio: res.data.bio || '', avatar: res.data.avatar || '' }
      avatarUrl.value = res.data.avatar ? `${baseUrl}/files/${res.data.avatar}` : ''
    }
  })
}

// 选择头像 → 打开裁剪弹窗
const chooseAvatar = (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (file.size > 2 * 1024 * 1024) {
    YkMessage({ type: 'error', message: '头像不能超过 2M' })
    return
  }
  cropperRef.value?.open(file)
}

// 裁剪上传成功 → 立即写库生效（头像即选即换，不用等「保存修改」）
const onCropped = async (fileName: string) => {
  form.value.avatar = fileName
  avatarUrl.value = `${baseUrl}/files/${fileName}`
  const res: any = await updateUserInfoApi({ avatar: fileName })
  if (res && res.code === 200) {
    userStore.setUser({ id: res.data.id, name: res.data.name, nickname: res.data.nickname, avatar: res.data.avatar })
    YkMessage({ type: 'success', message: '头像已更新' })
  } else {
    YkMessage({ type: 'error', message: res?.message || '头像保存失败' })
  }
}

// 保存：资料一次提交；密码三框任一填写则先改密码
const save = async () => {
  const nickname = form.value.nickname.trim()
  if (!nickname) {
    YkMessage({ type: 'warning', message: '昵称不能为空' })
    return
  }
  const wantsChangePsw = !!(psw.value.oldPsw || psw.value.newPsw || psw.value.confirmPsw)
  if (wantsChangePsw) {
    if (!psw.value.oldPsw) {
      YkMessage({ type: 'warning', message: '请输入原密码' })
      return
    }
    if (psw.value.newPsw.length < 6) {
      YkMessage({ type: 'warning', message: '新密码不少于 6 位' })
      return
    }
    if (psw.value.newPsw !== psw.value.confirmPsw) {
      YkMessage({ type: 'warning', message: '两次输入的新密码不一致' })
      return
    }
  }
  saving.value = true
  try {
    const res: any = await updateUserInfoApi({ nickname, bio: form.value.bio.trim(), avatar: form.value.avatar })
    if (!res || res.code !== 200) {
      YkMessage({ type: 'error', message: res?.message || '保存失败' })
      return
    }
    userStore.setUser({ id: res.data.id, name: res.data.name, nickname: res.data.nickname, avatar: res.data.avatar })

    if (wantsChangePsw) {
      const pr: any = await changePasswordApi({ oldPsw: psw.value.oldPsw, newPsw: psw.value.newPsw })
      if (!pr || pr.code !== 200) {
        YkMessage({ type: 'error', message: pr?.message || '密码修改失败，资料已保存' })
        return
      }
      psw.value = { oldPsw: '', newPsw: '', confirmPsw: '' }
      YkMessage({ type: 'success', message: '资料与密码已保存' })
      return
    }
    YkMessage({ type: 'success', message: '保存成功' })
  } finally {
    saving.value = false
  }
}

onMounted(loadInfo)
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.settings-view {
  width: 100%;
}

/* 设计稿：772 宽单栏表单卡 */
.settings-card {
  width: 772px;
  max-width: 100%;
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: 28px 32px 32px;
  box-sizing: border-box;

  &__title {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 24px;
  }

  &__subtitle {
    font-size: 17px;
    font-weight: 700;
    margin-bottom: 20px;
  }
}

.avatar-row {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 28px;

  &__ops {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__hint {
    font-size: 13px;
    color: rgba(30, 32, 37, 0.4);
  }
}

.avatar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 110px;
  height: 36px;
  border-radius: @radius-s;
  background: fade(@moyu-blue, 8%);
  color: @moyu-blue;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.field {
  margin-bottom: 24px;

  &__label {
    display: block;
    font-size: 15px;
    font-weight: 700;
    margin-bottom: 8px;
  }

  &__input {
    width: 400px;
    max-width: 100%;
    height: 44px;
    padding: 0 16px;
    border: none;
    border-radius: @radius-s;
    background: #f5f6f8;
    font-size: 15px;
    outline: none;
    box-sizing: border-box;
    color: @font-color-l;

    &:focus {
      box-shadow: 0 0 0 1.5px fade(@moyu-blue, 55%);
    }
  }

  &__textarea {
    height: 88px;
    padding: 12px 16px;
    resize: none;
    font-family: inherit;
    line-height: 1.6;
  }
}

.divider {
  height: 1px;
  background: rgba(30, 32, 37, 0.08);
  margin: 4px 0 24px;
}

.save-btn {
  width: 140px;
  height: 44px;
  border: none;
  border-radius: @radius-s;
  background: linear-gradient(90deg, @moyu-blue 0%, #4a7bff 100%);
  color: #fff;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}
</style>
