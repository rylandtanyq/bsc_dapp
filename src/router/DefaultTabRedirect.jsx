import { Navigate, useLocation } from 'react-router'

function DefaultTabRedirect({ defaultTabPath }) {
  const location = useLocation()
  return <Navigate to={`${defaultTabPath}${location.search}${location.hash}`} replace />
}

export default DefaultTabRedirect
