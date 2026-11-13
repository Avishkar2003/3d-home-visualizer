import { RouterProvider } from 'react-router/dom'
import { createAppRouter } from '@/app/router'

// Created once at module load, outside React, as React Router recommends.
const router = createAppRouter()

export function App() {
  return <RouterProvider router={router} />
}
