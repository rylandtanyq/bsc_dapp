import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import '../App.css'
import { tabConfig } from '../router/tabConfig.js'

function TabLayout() {
  const [keyboardOffset, setKeyboardOffset] = useState(0)
  const visibleTabs = tabConfig.filter((tab) => tab?.path)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
      return undefined
    }

    const { visualViewport } = window
    let maxViewportBottom = visualViewport.height + visualViewport.offsetTop

    const updateKeyboardOffset = () => {
      const viewportBottom = visualViewport.height + visualViewport.offsetTop
      maxViewportBottom = Math.max(maxViewportBottom, viewportBottom)

      const nextKeyboardOffset = Math.max(0, maxViewportBottom - viewportBottom)
      setKeyboardOffset(nextKeyboardOffset)
    }

    updateKeyboardOffset()
    visualViewport.addEventListener('resize', updateKeyboardOffset)
    visualViewport.addEventListener('scroll', updateKeyboardOffset)
    window.addEventListener('orientationchange', updateKeyboardOffset)

    return () => {
      visualViewport.removeEventListener('resize', updateKeyboardOffset)
      visualViewport.removeEventListener('scroll', updateKeyboardOffset)
      window.removeEventListener('orientationchange', updateKeyboardOffset)
    }
  }, [])

  return (
    <div className="app-shell">
      <main className="app-main">
        <Outlet />
      </main>

      <div
        className="tabbar-wrap"
        style={{ '--keyboard-offset': `${keyboardOffset}px` }}
      >
        <nav
          className="tabbar"
          aria-label="底部导航"
          style={{ '--tab-count': visibleTabs.length }}
        >
          {visibleTabs.map((tab) => (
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
