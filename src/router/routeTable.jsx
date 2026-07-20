import { Navigate } from 'react-router'
import TabLayout from '../layout/TabLayout.jsx'
import Assets from '../view/assets/index.jsx'
import Home from '../view/home/index.jsx'
import Invite from '../view/invite/index.jsx'
import Mine from '../view/mine/index.jsx'
import Stake from '../view/stake/index.jsx'
import StakeHistoryPage from '../view/stake/history.jsx'
import DefaultTabRedirect from './DefaultTabRedirect.jsx'
import { tabConfig } from './tabConfig.js'

const tabElementMap = {
  '/home': <Home />,
  '/stake': <Stake />,
  '/invite': <Invite />,
  '/assets': <Assets />,
  '/mine': <Mine />,
}

export const tabRoutes = tabConfig
  .filter((tab) => tab?.path && tabElementMap[tab.path])
  .map((tab) => ({
    ...tab,
    element: tabElementMap[tab.path],
  }))

const defaultTabPath = tabRoutes[0]?.path || '/stake'

export const routeTable = [
  {
    path: '/',
    element: <TabLayout />,
    children: [
      {
        index: true,
        element: <DefaultTabRedirect defaultTabPath={defaultTabPath} />,
      },
      ...tabRoutes.map(({ path, element }) => ({
        path: path.slice(1),
        element,
      })),
      {
        path: '*',
        element: <Navigate to={defaultTabPath} replace />,
      },
    ],
  },
  {
    path: '/stake-history',
    element: <StakeHistoryPage />,
  },
]
