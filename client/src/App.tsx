import { Link, Routes, Route } from 'react-router-dom'
import './App.css'
import Home from './pages/Home.tsx'
import About from './pages/About.tsx'

function App() {
  return (
    <div>
      <nav>
        <ul style={{ display: 'flex', gap: '1rem' }}>
          <li><Link to="/">Home</Link></li>
          <li><Link to="/about">About</Link></li>
        </ul>
      </nav>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
      </Routes>
    </div>
  )
}

export default App
