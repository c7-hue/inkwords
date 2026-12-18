<template>
  <!-- 点赞爱心：未赞=灰色轮廓空心，已赞=蓝色实心；点击 emit toggle（数字与 praise 表实时对齐） -->
  <!-- 2026-12-15 第十一轮②：点击瞬间播「爆心」动效——爱心弹跳 + 一圈扩散环（乐观播放不等接口回包） -->
  <span class="praise-heart" :class="{ 'praise-heart--on': praised, 'praise-heart--burst': bursting }" @click.stop="onToggle">
    <svg class="praise-heart__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        :fill="praised ? 'currentColor' : 'none'"
        :stroke="'currentColor'"
        stroke-width="1.8"
        stroke-linejoin="round"
      />
    </svg>
    <span class="praise-heart__count">{{ count || 0 }}</span>
  </span>
</template>

<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ praised?: boolean; count?: number }>()
const emit = defineEmits(['toggle'])

// 爆心：重触发动画要先关再开（同一元素连续点赞也能每下都弹）
const bursting = ref(false)
let burstTimer: ReturnType<typeof setTimeout> | null = null

const onToggle = () => {
  bursting.value = false
  requestAnimationFrame(() => {
    bursting.value = true
    if (burstTimer) clearTimeout(burstTimer)
    burstTimer = setTimeout(() => { bursting.value = false }, 480)
  })
  emit('toggle')
}
</script>

<style scoped lang="less">
@moyu-blue: #2b5aed;

.praise-heart {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  color: @font-color-ss;
  user-select: none;
  transition: color 0.18s ease;

  /* 爆心扩散环：默认隐形，burst 时从爱心中心荡开一圈 */
  &::before {
    content: '';
    position: absolute;
    left: 8px; /* 图标宽 16，中心 x=8 */
    top: 50%;
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
    border-radius: 50%;
    border: 2px solid @moyu-blue;
    opacity: 0;
    pointer-events: none;
  }

  &__icon {
    transition: transform 0.18s ease;
    flex-shrink: 0;
  }

  &:hover {
    color: @moyu-blue;
    .praise-heart__icon {
      transform: scale(1.18);
    }
  }

  &--on {
    color: @moyu-blue;
  }

  &--burst {
    &::before {
      animation: heart-ring 0.45s ease-out;
    }
    .praise-heart__icon {
      animation: heart-pop 0.45s ease;
    }
  }
}

@keyframes heart-pop {
  0% { transform: scale(1); }
  35% { transform: scale(1.5); }
  60% { transform: scale(0.82); }
  80% { transform: scale(1.14); }
  100% { transform: scale(1); }
}

@keyframes heart-ring {
  0% { transform: scale(0.35); opacity: 0.55; }
  100% { transform: scale(1.7); opacity: 0; }
}
</style>
