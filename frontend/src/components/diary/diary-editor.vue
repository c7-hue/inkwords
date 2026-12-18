<template>
  <div class="diary-editor">
    <div class="diary-editor__form">
      <div class="diary-editor__top">
         <input type="text" class="diary-editor__title" placeholder="请输入标题" v-model="diaryForm.title" maxlength="50"/>

         <yk-popover placement="bottomRight" title="选择天气">
          <template #content>
            <yk-space wrap :size="[32,20]" style="padding:16px 0 16px 14px">
              <div class="diary-editor__weather" v-for="item in weather" :key="item.id"
              :class="{'selected': diaryForm.weather_id === item.id}" @click="selectWeather(item.id)">
                <img :src="item.icon" :alt="item.name" />
              </div>
            </yk-space>
          </template>

          <!-- 这里显示当前选中的天气图标 -->
          <img :src="currentWeather?.icon" :alt="currentWeather?.name" />
         </yk-popover>
      </div>

      <yk-text-area v-model="diaryForm.content" :max-length="1600" placeholder="请输入..."
      :auto-size="{minRows:24,maxRows:24}" />

      <div class="diary-editor__picture">
        <UploadBox v-model="fileList" :multiple="true" accept="image/*" :limit="9" @remove="deletePhoto" />
      </div>
    </div>

    <div class="diary-editor__foot">
      <yk-space size="s">
        <yk-button type="secondary" @click="cancel">取消</yk-button>
        <yk-button @click="newDiary">发布随笔</yk-button>
      </yk-space>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, getCurrentInstance } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { weather } from '../../utils/weather';
import type { DiaryDate } from '../../utils/interface';
import { useFile } from '../../hooks/files'
import { useCode } from '../../hooks/code'
import { useUserStore } from '../../store/user'
import { createDiaryApi } from '../../api/index'
import UploadBox, { type UploadFile } from '../upload/UploadBox.vue'

const userStore = useUserStore()

const emits = defineEmits(['diaryData'])

const proxy: any = getCurrentInstance()?.proxy

const {tackleCode}=useCode()

// 没选天气时存 null，列表页就不显示天气图标
const createEmptyDiary = (): DiaryDate => ({
  id: 0,
  title: '',
  weather_id: null,
  moment: new Date(),
  content: '',
  picture: '',
})

const diaryForm = ref<DiaryDate>(createEmptyDiary())

const currentWeather = computed(() => weather.find((item) => item.id === diaryForm.value.weather_id))

const fileList = ref<UploadFile[]>([])

// 选择天气
const selectWeather = (id: number) => {
  diaryForm.value.weather_id = id
}

// 图片删除：刚上传还没保存的图片顺手删掉后端记录
const {deleteFile}=useFile()

const deletePhoto = (file: UploadFile) => {
  if (file.id) deleteFile({ id: file.id, url: file.url })
}

// 发布
const newDiary = () => {
  if (!diaryForm.value.title?.trim()) {
    YkMessage({ type: 'warning', message: '请输入标题' })
    return
  }
  if (!diaryForm.value.content?.trim()) {
    YkMessage({ type: 'warning', message: '请输入内容' })
    return
  }
  const data = {
    token: userStore.token,
    value: {
      ...diaryForm.value,
      // 图片格式与库里的历史格式一致：空格分隔的 JSON 串
      picture: fileList.value.map((file) => JSON.stringify({ id: file.id, url: file.url })).join(' '),
      moment: new Date(),
    },
  }
  createDiaryApi(data).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      emits('diaryData', { ...diaryForm.value, id: res.id })
      // 清空内容
      diaryForm.value = createEmptyDiary()
      fileList.value = []
      proxy.$message({ type: 'primary', message: '发布成功' })
    }
  })
}

// 取消
const cancel = () => {
  diaryForm.value = createEmptyDiary()
  fileList.value = []
}

</script>

<style lang="less" scoped>
.diary-editor{
  background: @bg-color-l;
  border-radius: @radius-m;
  width: 100%;
  box-sizing: border-box;

  &__form{
    padding: @space-xl;
  }

  &__top{
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: @space-m;
  }

  &__title{
    flex: 1;
    min-width: 0;
    font-size: 26px;
    font-weight: bold;
    color:@font-color-l;
    padding-bottom: @space-m;
  }
  &__picture{
    padding-top: @space-xl;
  }

  /* 确保相对定位，这样 ::before 的绝对定位才有效 */
  &__weather {
    position: relative;
    cursor: pointer;
    img {
      width: 24px;
      height: 24px;
      display: block;
    }
  }

  .selected{
    &::before{
      position: absolute;
      bottom:-6px;
      left: 50%;
      transform: translateX(-50%); /* 让圆点居中 */
      content:"";
      display:block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: @pcolor;
    }
  }

  input{
    border: none;
    background: transparent;
    outline: none;

    &::placeholder{
      color:@gray-4;
    }
  }

  &__foot{
    display: flex;
    justify-content: end;
    padding: @space-m;
    border-top: 1px solid @line-color-s;
  }
}
</style>

<style lang="less">
.diary-editor{
  .yk-text-area{
    background-color: transparent;
    border:none;
    border-radius: 0;
    padding:0px;
  }
  .yk-text-area__inner{
    font-size: 18px;
    line-height: 1.5;
    &::placeholder{
      color:@gray-5;
    }
  }
}
</style>
