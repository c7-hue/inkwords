<template>
  <div class="user-edit">
    <div class="user-edit__topbar">
      <p class="user-edit__topbar__title">{{ editId ? '编辑笔记' : '写笔记' }}</p>
      <yk-space align="center" dir="horizontal" :size="16">
        <yk-text type="secondary" v-show="nowMoment">{{ nowMoment }}保存</yk-text>
        <!-- 2026-12-15 张总验收：发布方式显性化三选项 —— 发布到社区 / 私密自己看 / 导出PDF发外站 -->
        <yk-space dir="horizontal" :size="8" align="center" v-show="!isPublishedNote">
          <span class="vis-label">发布方式</span>
          <span class="vis-opt" :class="{ 'vis-opt--on': visibility }" @click="visibility = true">🌏 发布到社区</span>
          <span class="vis-opt" :class="{ 'vis-opt--on': !visibility }" @click="visibility = false">🔒 仅自己可见</span>
        </yk-space>
        <!-- 已上架的笔记不显示「存草稿」，避免发布态被退回草稿箱 -->
        <yk-button v-show="!isPublishedNote" @click="submit('draft')">存草稿</yk-button>
        <yk-button :disabled="exportingPdf" @click="exportPdf">{{ exportingPdf ? '导出中...' : '导出PDF' }}</yk-button>
        <yk-button type="primary" @click="submit('publish')">{{ mainButtonText }}</yk-button>
      </yk-space>
    </div>

    <div class="user-edit__workspace">
      <div class="user-edit__editor-shell">
        <editor
          ref="editorRef"
          style="width: 100%;"
          @editors="onEditorData"
          :content="defaultContent"
        >
          <Forms
            ref="formsRef"
            :classify="0"
            @formData="onFormData"
            style="width: 100%;"
            :form="defaultForm"
          ></Forms>
        </editor>
      </div>
      <div class="user-edit__side">
        <ArticleAIWriter
          :get-content="getEditorContent"
          :get-selected-text="getSelectedText"
          :current-title="formData?.title"
          :current-summary="formData?.introduce"
          @insert-html="insertAIHtml"
          @replace-selection="replaceAISelection"
          @apply-meta="applyAIMeta"
          @before-apply="saveVersionBeforeAI"
        />
        <ArticleVersionPanel
          ref="versionPanelRef"
          :storage-key="versionStorageKey"
          :get-snapshot="getArticleSnapshot"
          @restore="restoreArticleSnapshot"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import editor from '../../components/editor/editor.vue'
import Forms from '../../components/forms/forms.vue'
import ArticleAIWriter from '../../components/ai/ArticleAIWriter.vue'
import ArticleVersionPanel from '../../components/ai/ArticleVersionPanel.vue'
import { noteForEditApi, createNoteApi, updateNoteApi } from '../../api/community'
import { exportNotePdf } from '../../utils/exportPdf'
import { useUserStore } from '../../store/user'
import { onBeforeRouteLeave } from 'vue-router'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const editorRef = ref<InstanceType<typeof editor> | null>(null)
const formsRef = ref<InstanceType<typeof Forms> | null>(null)
const versionPanelRef = ref<InstanceType<typeof ArticleVersionPanel> | null>(null)

const editId = route.query.id ? Number(route.query.id) : 0
const visibility = ref<boolean>(true)
// 编辑中的笔记当前状态：0=草稿 1=已上架（新建时视为草稿流程）
const editingState = ref<number>(0)
const isPublishedNote = computed(() => !!editId && editingState.value === 1)
const mainButtonText = computed(() => (visibility.value ? '发布' : '保存'))
const formData = ref<any>({ title: '', introduce: '', label: [], subset_id: 0, cover: '' })
const defaultContent = ref<string>('')
const defaultForm = ref<any>(null)
const nowMoment = ref<string>('')
const submitting = ref(false)

const versionStorageKey = computed(() => `article-version:${editId || 'new'}`)

type Snapshot = { title?: string; introduce?: string; label?: string[]; subset_id?: number; cover?: string; content?: string }

// 表单数据回传
const onFormData = (e: any) => {
  formData.value = e
}

// 编辑器每次变化都会触发；正文在提交时通过 editorRef.getHtml() 读取，这里无需处理
const onEditorData = () => {
  // editor 组件挂载后触发
}

// 编辑模式：拉取已有笔记
if (editId) {
  noteForEditApi({ articleId: editId }).then((res: any) => {
    if (res && res.code === 200) {
      const d = res.data
      defaultContent.value = d.content || ''
      visibility.value = d.visibility === 1
      editingState.value = d.state === 0 ? 0 : 1
      defaultForm.value = {
        title: d.title,
        introduce: d.introduce,
        label: Array.isArray(d.label) ? d.label : (d.label ? d.label.split(',') : []),
        subset_id: d.subset_id,
        cover: d.cover || ''
      }
      formData.value = { ...defaultForm.value }
    } else {
      YkMessage({ message: res.message || '笔记不可编辑', type: 'error' })
      router.push('/mynotes')
    }
  })
}

const getEditorContent = () => editorRef.value?.getHtml() || ''
const getSelectedText = () => editorRef.value?.getSelectionText() || ''
const insertAIHtml = (html: string) => editorRef.value?.insertHtml(html)
const replaceAISelection = (html: string) => editorRef.value?.replaceSelection(html)
const applyAIMeta = (suggestion: { title?: string; introduce?: string; tags?: string[]; categoryName?: string }) => {
  formsRef.value?.applyAISuggestion(suggestion)
}
const saveVersionBeforeAI = () => versionPanelRef.value?.saveManual()

const getArticleSnapshot = (): Snapshot => ({
  title: formData.value?.title || '',
  introduce: formData.value?.introduce || '',
  label: Array.isArray(formData.value?.label) ? [...formData.value.label] : [],
  subset_id: formData.value?.subset_id,
  cover: formData.value?.cover || '',
  content: getEditorContent()
})

const restoreArticleSnapshot = (snapshot: Snapshot) => {
  formsRef.value?.setFormData({
    title: snapshot.title || '',
    introduce: snapshot.introduce || '',
    label: Array.isArray(snapshot.label) ? snapshot.label : [],
    subset_id: snapshot.subset_id,
    cover: snapshot.cover || ''
  })
  editorRef.value?.setHtml(snapshot.content || '')
}

// 提交：mode='publish' 发布/保存（上架）；mode='draft' 存草稿（state=0，不进审核不进信息流）
const submit = (mode: 'publish' | 'draft') => {
  if (submitting.value) return
  const content = getEditorContent()
  // 2026-12-15 张总验收：表单只要标题+正文+tag——简介框已删，为空时自动取正文前 50 字（信息流卡片摘要位要用）
  const plain = String(content || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  const introduce = (formData.value?.introduce || '').trim() || plain.slice(0, 50)
  // 2026-12-15 张总验收：没单独设封面时，自动取正文里第一张本站插图当封面（信息流/主页卡片要展示）；
  // 外链图（防盗链会裂）与 base64 草稿图跳过，只认本站 /files/ 路径
  let cover = formData.value?.cover || ''
  if (!cover) {
    const m = String(content || '').match(/<img[^>]+src=["']([^"']+)["']/i)
    if (m && m[1] && m[1].includes('/files/')) {
      cover = m[1].split('/files/').pop() || ''
    }
  }
  const data: any = {
    title: (formData.value?.title || '').trim(),
    introduce,
    label: Array.isArray(formData.value?.label) ? formData.value.label : [],
    subset_id: formData.value?.subset_id || 0,
    cover,
    content,
    visibility: visibility.value ? 1 : 0
  }
  if (mode === 'draft') data.state = 0
  else if (editId && editingState.value === 0) data.state = 1 // 草稿点「发布/保存」= 正式上架
  if (!data.title) { YkMessage({ message: mode === 'draft' ? '草稿至少需要一个标题' : '请填写标题', type: 'warning' }); return }
  if (mode === 'publish' && (!content || content === '<p><br></p>')) { YkMessage({ message: '请输入正文内容', type: 'warning' }); return }
  submitting.value = true
  nowMoment.value = ''
  if (editId) {
    updateNoteApi({ articleId: editId, value: data }).then((res: any) => {
      submitting.value = false
      if (res && res.code === 200) {
        nowMoment.value = '已'
        YkMessage({ message: mode === 'draft' ? '已存为草稿' : '保存成功', type: 'success' })
        router.push(mode === 'draft' ? '/drafts' : '/mynotes')
      } else {
        YkMessage({ message: res.message || '保存失败', type: 'error' })
      }
    }).catch(() => { submitting.value = false })
  } else {
    createNoteApi(data).then((res: any) => {
      submitting.value = false
      if (res && res.code === 200) {
        nowMoment.value = '已'
        if (mode === 'draft') {
          YkMessage({ message: '已存为草稿，可在「我的草稿」继续编辑', type: 'success' })
          router.push('/drafts')
          return
        }
        if (res.data.visibility === 1 && res.data.audit_status === 0) {
          YkMessage({ message: '发布成功！笔记进入审核，通过后社区可见', type: 'success' })
        } else {
          YkMessage({ message: '保存成功', type: 'success' })
        }
        router.push('/mynotes')
      } else {
        YkMessage({ message: res.message || '发布失败', type: 'error' })
      }
    }).catch(() => { submitting.value = false })
  }
}

onBeforeRouteLeave(() => {
  versionPanelRef.value?.saveDraft()
  return true
})

// 导出 PDF：不发到平台，下载后自行复制粘贴到小红书等外站（不入库、不审核）
const exportingPdf = ref(false)
const exportPdf = async () => {
  const title = (formData.value?.title || '').trim()
  const content = getEditorContent()
  if (!title) { YkMessage({ message: '导出前请先填写标题', type: 'warning' }); return }
  if (!content || content === '<p><br></p>') { YkMessage({ message: '正文还是空的，没什么可导出', type: 'warning' }); return }
  if (exportingPdf.value) return
  exportingPdf.value = true
  try {
    const el = document.createElement('div')
    el.innerHTML = content
    await exportNotePdf(el, {
      title,
      author: (userStore as any).nickname || (userStore as any).name || '墨语用户',
      date: new Date().toLocaleString('zh-CN', { hour12: false }),
      labels: Array.isArray(formData.value?.label) ? formData.value.label : [],
    })
    YkMessage({ message: '已导出 PDF，可下载后自行发布到小红书等平台', type: 'success' })
  } catch {
    YkMessage({ message: '导出失败，请重试', type: 'error' })
  } finally {
    exportingPdf.value = false
  }
}
</script>

<style lang="less" scoped>
.user-edit {
  width: 100%;

  &__topbar {
    border-radius: @radius-m;
    background: @bg-color-l;
    padding: @space-m @space-xl;
    margin-bottom: @space-l;
    display: flex;
    justify-content: space-between;
    align-items: center;

    &__title {
      font-size: 20px;
      font-weight: 600;
    }
  }

  &__workspace {
    display: grid;
    grid-template-columns: 1fr 320px;
    align-items: start;
    gap: @space-l;
  }

  &__editor-shell {
    min-width: 0;
  }

  &__side {
    display: flex;
    flex-direction: column;
    gap: @space-l;
    min-height: 0;
    overflow: hidden;
  }
}

.vis-label {
  font-size: 15px;
  color: @font-color-s;
}

/* 发布方式选项：灰底胶囊，选中蓝底白字（比 switch 开关更醒目） */
.vis-opt {
  height: 30px;
  padding: 0 14px;
  border-radius: 999px;
  background: @bg-color-m;
  color: rgba(30, 32, 37, 0.64);
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  user-select: none;

  &:hover { color: #1e2025; }

  &--on {
    background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
    color: #fff;
    font-weight: 700;
  }
}

.vis-hint {
  font-size: 14px;
  color: @font-color-ss;
}
</style>
