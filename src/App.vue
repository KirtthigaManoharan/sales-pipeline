<!-- <script setup lang="ts"></script>

<template>
  <h1>You did it!</h1>
  <p>
    Visit <a href="https://vuejs.org/" target="_blank" rel="noopener">vuejs.org</a> to read the
    documentation
  </p>
</template>

<style scoped></style> -->



<script lang="ts">
import { defineComponent } from 'vue'
import { generateUsers } from './utils/generateUsers'
import { generateDeals } from './utils/generateDeals'

export default defineComponent({
  name: 'App',

  mounted() {
    console.time('Dataset generation')

    const users = generateUsers()
    const deals = generateDeals(users)

    console.timeEnd('Dataset generation')

    console.log('Total users:', users.length)
    console.log('Total deals:', deals.length)

    console.log(
      'Unique deal IDs:',
      new Set(deals.map(deal => deal.id)).size,
    )

    console.table(
      deals.reduce<Record<string, number>>((result, deal) => {
        result[deal.stage] = (result[deal.stage] ?? 0) + 1
        return result
      }, {}),
    )

    console.table(deals.slice(0, 5))
  },
})
</script>

<template>
  <main>
    <h1>Sales Pipeline</h1>
    <p>Data foundation initialized.</p>
    <p>Open the browser console to verify the dataset.</p>
  </main>
</template>
