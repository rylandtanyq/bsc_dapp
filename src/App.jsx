import { RouterProvider } from 'react-router'
import router from './router/index.jsx'
import { WalletProvider } from './hooks/useWallet.js'

function App() {
  return (
    <WalletProvider>
      <RouterProvider router={router} />
    </WalletProvider>
  )
}

export default App
