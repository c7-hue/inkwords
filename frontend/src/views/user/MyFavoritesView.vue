<template>
  <div class="my-favs">
    <div class="my-favs__bar">
      <p class="title">我的收藏（{{ total }}）</p>
    </div>

    <div class="my-favs__list">
      <div class="fav-row" v-for="f in list" :key="f.article_id" @click="goNote(f.article_id)">
        <div class="fav-row__main">
          <p class="fav-row__title">{{ f.title || '（笔记已删除）' }}</p>
          <p class="fav-row__meta">作者：{{ f.nickname || '佚名' }} · 收藏于 {{ f.fav_moment }}</p>
        </div>
        <yk-text type="danger" style="cursor: pointer;" @click.stop="removeFav(f.article_id)">取消收藏</yk-text>
      </div>

      <div class="empty" v-show="list.length === 0">
        <yk-empty description="收藏夹是空的，去信息流逛逛吧" type="secondary"></yk-empty>
      </div>

      <div class="pagination" v-show="total / pageSize > 1">
        <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { myFavoritesApi, favApi } from '../../api/community'

const router = useRouter()

const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 10

const getData = () => {
  myFavoritesApi({ pageSize, nowPage: nowPage.value }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const removeFav = (id: number) => {
  favApi({ articleId: id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已取消收藏', type: 'success' })
      getData()
    }
  })
}

const changePage = (e: number) => {
  nowPage.value = e
  getData()
}

const goNote = (id: number) => router.push({ path: '/note', query: { id } })

onMounted(getData)
</script>

<style lang="less" scoped>
.my-favs {
  width: 100%;

  &__bar {
    padding: @space-m @space-l;
    background: @bg-color-l;
    border-radius: @radius-m;
    margin-bottom: @space-l;

    .title {
      font-size: 18px;
      font-weight: 600;
    }
  }

  // 列表容器用普通 flex 列：yk-space 默认 align=start，子项会按内容收缩导致行宽不齐、空状态偏左
  &__list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
}

.fav-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: @space-l;
  background: @bg-color-l;
  border-radius: @radius-m;
  cursor: pointer;

  &:hover {
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-size: 17px;
    font-weight: 600;
  }

  &__meta {
    font-size: 14px;
    color: @font-color-s;
    margin-top: 4px;
  }
}

.empty {
  height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: @space-m 0;
}
</style>
