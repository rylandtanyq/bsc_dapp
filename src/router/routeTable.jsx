import { Navigate } from 'react-router'
import TabLayout from '../layout/TabLayout.jsx'
import Assets from '../view/assets/index.jsx'
import Home from '../view/home/index.jsx'
import Invite from '../view/invite/index.jsx'
import Mine from '../view/mine/index.jsx'
import Stake from '../view/stake/index.jsx'
import { tabConfig } from './tabConfig.js'

export const tabRoutes = [
  {
    ...tabConfig[0],
    element: <Home />,
  },
  {
    ...tabConfig[1],
    element: <Stake />,
  },
  {
    ...tabConfig[2],
    element: <Invite />,
  },
  {
    ...tabConfig[3],
    element: <Assets />,
  },
  {
    ...tabConfig[4],
    element: <Mine />,
  },
]

export const routeTable = [
  {
    path: '/',
    element: <TabLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="/home" replace />,
      },
      ...tabRoutes.map(({ path, element }) => ({
        path: path.slice(1),
        element,
      })),
      {
        path: '*',
        element: <Navigate to="/home" replace />,
      },
    ],
  },
]
