import { NavLink, Outlet } from 'react-router'
import '../App.css'
import { tabConfig } from '../router/tabConfig.js'

function TabLayout() {
  return (
    <div className="app-shell">
      <main className="app-main">
        <Outlet />
      </main>

      <div className="tabbar-wrap">
        <nav className="tabbar" aria-label="底部导航">
          {tabConfig.map((tab) => (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                `tabbar__item${isActive ? ' is-active' : ''}`
              }
            >
              <i
                className={`iconfont ${tab.icon} tabbar__icon ${tab.iconClassName || ''}`}
                aria-hidden="true"
              ></i>
              <span className="tabbar__label">{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

export default TabLayout
