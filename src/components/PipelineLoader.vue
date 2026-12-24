<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  props: {
    message: {
      type: String,
      default: "Preparing sales pipeline…",
    },
  },
});
</script>

<template>
  <section
    class="pipeline-loader"
    :aria-busy="true"
    aria-label="Loading sales pipeline"
  >
    <div class="loading-status" role="status" aria-live="polite">
      <span class="loading-orbit" aria-hidden="true"></span>
      <div>
        <strong>{{ message }}</strong>
        <p>The first visit may take a few seconds longer.</p>
      </div>
    </div>

    <div class="loading-skeleton" aria-hidden="true">
      <div class="loading-cards">
        <div v-for="index in 8" :key="index" class="loading-card">
          <div class="placeholder label-line"></div>
          <div class="placeholder count-line"></div>
          <div class="placeholder caption-line"></div>
          <div class="placeholder share-line"></div>
        </div>
      </div>

      <div class="loading-workspace">
        <div class="loading-toolbar">
          <div class="placeholder search-line"></div>
          <div class="placeholder filter-line"></div>
          <div class="placeholder filter-line"></div>
        </div>
        <div class="loading-table">
          <div class="loading-table-header">
            <div v-for="column in 6" :key="column" class="placeholder"></div>
          </div>
          <div v-for="row in 7" :key="row" class="loading-row">
            <div class="placeholder checkbox-line"></div>
            <div class="loading-name">
              <div class="placeholder name-line"></div>
              <div class="placeholder company-line"></div>
            </div>
            <div class="placeholder value-line"></div>
            <div class="placeholder owner-line"></div>
            <div class="placeholder stage-line"></div>
            <div class="placeholder status-line"></div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pipeline-loader {
  width: 100%;
  margin: 0 auto;
  display: grid;
  gap: 16px;
  min-width: 0;
}
.loading-status {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 17px 20px;
  border: 1px solid #dbeafe;
  border-radius: 12px;
  background: #fff;
}
.loading-status strong {
  display: block;
  font-size: 15px;
  font-weight: 700;
  color: #0f172a;
}
.loading-status p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #64748b;
}
.loading-orbit {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border: 3px solid #dbeafe;
  border-top-color: #2563eb;
  border-radius: 50%;
  animation: orbit 0.8s linear infinite;
}
.loading-skeleton {
  display: grid;
  gap: 16px;
  min-width: 0;
}
.loading-cards {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 10px;
}
.loading-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 14px;
  min-width: 0;
}
.placeholder {
  background: linear-gradient(100deg, #e9eef5 25%, #f7f9fc 50%, #e9eef5 75%);
  background-size: 220% 100%;
  animation: shimmer 1.8s ease-in-out infinite;
  border-radius: 5px;
  height: 12px;
}
.label-line {
  width: 76%;
}
.count-line {
  width: 64%;
  height: 24px;
  margin-top: 15px;
}
.caption-line {
  width: 75%;
  height: 9px;
  margin-top: 10px;
}
.share-line {
  width: 100%;
  height: 5px;
  margin-top: 11px;
}
.loading-workspace {
  overflow: hidden;
  border: 1px solid #e2e8f0;
  background: #fff;
  border-radius: 12px;
}
.loading-toolbar {
  padding: 16px;
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.search-line {
  width: min(270px, 100%);
  height: 34px;
}
.filter-line {
  width: 105px;
  height: 34px;
}
.loading-table {
  overflow: hidden;
}
.loading-table-header,
.loading-row {
  display: grid;
  grid-template-columns: 20px minmax(120px, 2.3fr) minmax(68px, 1fr) minmax(
      65px,
      1fr
    ) minmax(100px, 1.2fr) minmax(65px, 0.8fr);
  align-items: center;
  gap: 15px;
  padding: 13px 16px;
  border-top: 1px solid #eef2f7;
}
.loading-table-header {
  background: #f8fafc;
}
.loading-table-header > div {
  height: 10px;
  width: 72%;
}
.checkbox-line {
  width: 15px;
  height: 15px;
}
.name-line {
  width: 80%;
  height: 13px;
}
.company-line {
  width: 55%;
  height: 9px;
  margin-top: 7px;
}
.value-line,
.owner-line,
.status-line {
  width: 80%;
}
.stage-line {
  height: 25px;
  width: 90%;
}
@keyframes orbit {
  to {
    transform: rotate(360deg);
  }
}
@keyframes shimmer {
  from {
    background-position: 120% 0;
  }
  to {
    background-position: -120% 0;
  }
}
@media (max-width: 1199px) {
  .loading-cards {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .loading-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .loading-table-header,
  .loading-row {
    grid-template-columns: 15px minmax(80px, 2fr) minmax(50px, 1fr) minmax(
        65px,
        1fr
      );
    gap: 9px;
    padding: 11px;
  }
  .loading-table-header > :nth-child(n + 5),
  .owner-line,
  .status-line {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .loading-orbit,
  .placeholder {
    animation: none;
  }
  .placeholder {
    background: #e9eef5;
  }
}
</style>
