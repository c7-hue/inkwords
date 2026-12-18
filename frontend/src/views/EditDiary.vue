<template>
  <div class="edit-diary">
    <div class="edit-diary__topbar">
      <div>
        <p class="edit-diary__eyebrow">Diary</p>
        <p class="edit-diary__topbar__title">新建随笔</p>
      </div>
      <yk-space>
        <yk-button type="secondary" @click="cancel">取消</yk-button>
        <yk-button type="primary" @click="publishDiary">发布</yk-button>
      </yk-space>
    </div>

    <div class="edit-diary__content">
      <main class="edit-diary__main">
        <section class="diary-paper">
          <div class="paper-date">
            <span>{{ today.month }}</span>
            <strong>{{ today.day }}</strong>
          </div>

          <input
            class="diary-title"
            placeholder="给今天起一个标题"
            maxlength="50"
            v-model="diaryForm.title"
          />

          <textarea
            class="diary-content"
            placeholder="写下今天发生的小事、情绪、灵感，或者一段想保存下来的生活片段..."
            maxlength="1600"
            v-model="diaryForm.content"
          />

          <div class="image-zone">
            <div class="image-zone__text">
              <p>添加今日照片</p>
              <span>记录风景、美食、猫猫或者任何值得留下的瞬间</span>
            </div>
            <UploadBox v-model="fileList" :multiple="true" accept="image/*" :limit="9" @remove="removePhoto" />
          </div>
        </section>
      </main>

      <aside class="edit-diary__sidebar">
        <section class="setting-card">
          <div class="card-title">
            <p>发布设置</p>
            <span>补充这篇随笔的信息</span>
          </div>

          <label class="field-block">
            <span>日期</span>
            <input type="date" v-model="diaryForm.date" :max="today.date" />
          </label>

          <div class="field-block">
            <span>天气</span>
            <div class="weather-grid">
              <button
                v-for="item in weather"
                :key="item.id"
                type="button"
                class="weather-item"
                :class="{ active: diaryForm.weather_id === item.id }"
                @click="diaryForm.weather_id = item.id"
              >
                <img :src="item.icon" :alt="item.name">
                <small>{{ item.name }}</small>
              </button>
            </div>
          </div>

          <div class="field-block">
            <span>心情</span>
            <div class="mood-list">
              <button
                v-for="item in moods"
                :key="item.id"
                type="button"
                :class="{ active: diaryForm.mood === item.id }"
                @click="diaryForm.mood = item.id"
              >
                <strong>{{ item.icon }}</strong>
                <span>{{ item.name }}</span>
              </button>
            </div>
          </div>
        </section>

        <section class="preview-card">
          <p>写作状态</p>
          <div class="stat-row">
            <span>标题</span>
            <strong>{{ diaryForm.title.length || 0 }} 字</strong>
          </div>
          <div class="stat-row">
            <span>正文</span>
            <strong>{{ diaryForm.content.length || 0 }} 字</strong>
          </div>
          <div class="stat-row">
            <span>天气</span>
            <strong>{{ currentWeatherName }}</strong>
          </div>
          <div class="stat-row">
            <span>图片</span>
            <strong>{{ fileList.length }} 张</strong>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { weather } from '../utils/weather'
import { createDiaryApi } from '../api'
import { useCode } from '../hooks/code'
import { useFile } from '../hooks/files'
import { useUserStore } from '../store/user'
import UploadBox, { type UploadFile } from '../components/upload/UploadBox.vue'

const date = new Date()
const pad = (value: number) => String(value).padStart(2, '0')

const todayDate = () => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const diaryForm = reactive({
  title: '',
  content: '',
  date: todayDate(),
  weather_id: null as number | null,
  mood: 0,
})

const router = useRouter()
const userStore = useUserStore()
const { tackleCode } = useCode()
const { deleteFile } = useFile()

const fileList = ref<UploadFile[]>([])

const today = computed(() => {
  const selectedDate = diaryForm.date ? new Date(`${diaryForm.date}T12:00:00`) : new Date()
  const validDate = Number.isNaN(selectedDate.getTime()) ? new Date() : selectedDate

  return {
    date: todayDate(),
    month: `${validDate.getFullYear()}.${pad(validDate.getMonth() + 1)}`,
    day: pad(validDate.getDate()),
  }
})

const moods = [
  { id: 0, name: '平静', icon: 'Calm' },
  { id: 1, name: '开心', icon: 'Nice' },
  { id: 2, name: '疲惫', icon: 'Tired' },
  { id: 3, name: '期待', icon: 'Hope' },
]

const currentWeatherName = computed(() => {
  return weather.find((item) => item.id === diaryForm.weather_id)?.name || '未选择'
})

// 移除图片：还没保存的随笔，后端文件记录也一并删掉
const removePhoto = (file: UploadFile) => {
  if (file.id) deleteFile({ id: file.id, url: file.url })
}

const resetDiary = () => {
  diaryForm.title = ''
  diaryForm.content = ''
  diaryForm.date = todayDate()
  diaryForm.weather_id = null
  diaryForm.mood = 0
  fileList.value = []
}

const cancel = () => {
  resetDiary()
  router.back()
}

const publishDiary = () => {
  if (!diaryForm.title.trim()) {
    YkMessage({ type: 'warning', message: '请输入随笔标题' })
    return
  }

  if (!diaryForm.content.trim()) {
    YkMessage({ type: 'warning', message: '请输入随笔内容' })
    return
  }

  // 图片格式与库里的历史格式一致：空格分隔的 JSON 串
  const picture = fileList.value
    .map((file) => JSON.stringify({ id: file.id, url: file.url }))
    .join(' ')

  const selectedDate = new Date(`${diaryForm.date} 12:00:00`)
  const request = {
    token: userStore.token,
    value: {
      title: diaryForm.title,
      content: diaryForm.content,
      picture,
      weather_id: diaryForm.weather_id,
      mood: diaryForm.mood,
      moment: Number.isNaN(selectedDate.getTime()) ? new Date() : selectedDate,
    },
  }

  createDiaryApi(request).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      YkMessage({ type: 'success', message: '发布成功' })
      resetDiary()
      router.push('/diary')
    }
  })
}
</script>

<style lang="less" scoped>
.edit-diary {
  min-height: calc(100vh - 72px);
  padding: @space-xl 80px 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.84), rgba(247, 249, 252, 0.94)),
    radial-gradient(circle at 12% 8%, rgba(43, 90, 237, 0.08), transparent 32%);

  &__topbar {
    width: min(1540px, calc(100vw - 160px));
    box-sizing: border-box;
    border-radius: @radius-m;
    background: @bg-color-l;
    padding: @space-l @space-xl;
    margin-bottom: @space-l;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06);

    &__title {
      font-size: 26px; line-height: 1.34;;
      font-weight: 700;
      margin: 2px 0 0;
    }
  }

  &__eyebrow {
    margin: 0;
    color: @pcolor;
    font-size: 14px;
    font-weight: 700;
    text-transform: uppercase;
  }

  &__content {
    width: min(1540px, calc(100vw - 160px));
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: @space-l;
    align-items: stretch;
  }
}

.edit-diary__main {
  min-height: 0;
}

.diary-paper,
.setting-card,
.preview-card {
  border-radius: @radius-m;
  background: @bg-color-l;
  box-shadow: 0 16px 46px rgba(15, 23, 42, 0.07);
}

.diary-paper {
  position: relative;
  height: 100%;
  box-sizing: border-box;
  min-height: 640px;
  padding: 44px 52px 36px 132px;
  display: flex;
  flex-direction: column;
}

.paper-date {
  position: absolute;
  top: 44px;
  left: 40px;
  width: 64px;
  border-radius: 8px;
  overflow: hidden;
  text-align: center;
  border: 1px solid @line-color-s;

  span {
    display: block;
    padding: 7px 0;
    background: @pcolor;
    color: #fff;
    font-size: 14px;
  }

  strong {
    display: block;
    padding: 12px 0;
    font-size: 30px;
    color: @font-color-l;
    background: #fff;
  }
}

.diary-title,
.diary-content,
.field-block input {
  width: 100%;
  box-sizing: border-box;
  border: none;
  outline: none;
  background: transparent;
}

.diary-title {
  padding: 6px 0 20px;
  border-bottom: 1px solid @line-color-s;
  color: @font-color-l;
  font-size: 32px;
  font-weight: 700;

  &::placeholder {
    color: @gray-4;
  }
}

.diary-content {
  flex: 1;
  min-height: 390px;
  resize: vertical;
  margin-top: 24px;
  color: @font-color-l;
  font-size: 18px;
  line-height: 1.9;

  &::placeholder {
    color: @gray-4;
  }
}

.image-zone {
  flex: none;
  margin-top: 24px;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: @space-m;
  background: #f8fafc;

  p {
    margin: 0 0 4px;
    font-weight: 700;
    color: @font-color-l;
  }

  span {
    color: @font-color-s;
    font-size: 15px;
  }
}

.edit-diary__sidebar {
  display: flex;
  flex-direction: column;
  gap: @space-l;
}

.setting-card,
.preview-card {
  padding: @space-xl;
}

.card-title {
  margin-bottom: @space-l;

  p {
    margin: 0;
    font-size: 20px; line-height: 1.4;;
    font-weight: 700;
  }

  span {
    display: block;
    margin-top: 4px;
    color: @font-color-s;
    font-size: 15px;
  }
}

.field-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: @space-l;

  > span {
    color: @font-color-l;
    font-weight: 700;
  }

  input {
    height: 42px;
    padding: 0 12px;
    border-radius: 8px;
    background: #f3f6fb;
    color: @font-color-l;
  }
}

.weather-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.weather-item,
.mood-list button {
  border: 1px solid transparent;
  border-radius: 8px;
  background: #f3f6fb;
  color: @font-color-l;
  cursor: pointer;
  transition: all @animatb;
}

.weather-item {
  height: 68px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;

  img {
    width: 22px;
    height: 22px;
  }

  small {
    font-size: 14px;
  }

  &.active {
    border-color: @pcolor;
    background: rgba(43, 90, 237, 0.08);
  }
}

.mood-list {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;

  button {
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;

    strong {
      font-size: 14px;
      color: @pcolor;
    }

    &.active {
      border-color: @pcolor;
      background: rgba(43, 90, 237, 0.08);
      font-weight: 700;
    }
  }
}

.preview-card {
  p {
    margin: 0 0 @space-m;
    font-weight: 700;
    color: @font-color-l;
  }
}

.stat-row {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  border-top: 1px solid @line-color-s;
  color: @font-color-s;

  strong {
    color: @font-color-l;
  }
}

@media (max-width: 1200px) {
  .edit-diary {
    padding-left: @space-xl;
    padding-right: @space-xl;

    &__topbar,
    &__content {
      width: 100%;
    }

    &__content {
      grid-template-columns: 1fr;
    }
  }

  .diary-paper {
    padding-left: 112px;
  }
}
</style>
