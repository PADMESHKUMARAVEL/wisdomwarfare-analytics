import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, ComposedChart, Scatter, Sector, Line
} from 'recharts';
import {
  FaUsers, FaCheckCircle, FaChartLine,
  FaChartPie, FaCalendarAlt, FaDownload, FaFilter,
  FaArrowUp, FaArrowDown, FaStar, FaGraduationCap,
  FaSignOutAlt, FaSearch, FaTimes, FaCheck, FaTimesCircle,
  FaFire, FaLeaf, FaTrophy, FaBolt, FaCog, FaEdit, FaSave
} from 'react-icons/fa';
import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
import styles from './TeacherAnalyticsDashboard.module.css';

/* ── Chart palette (Obsidian Executive) ── */
const CHART = {
  grid:    'rgba(255,255,255,0.04)',
  axis:    '#334155',
  tooltip: {
    contentStyle: {
      background: '#161b26',
      border: '1px solid rgba(255,255,255,0.09)',
      borderRadius: 8,
      boxShadow: '0 16px 48px rgba(0,0,0,0.55)',
      padding: '0.625rem 0.9rem',
      fontFamily: 'IBM Plex Sans, sans-serif',
    },
    labelStyle:   { color: '#f1f5f9', fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.78rem', marginBottom: 4 },
    itemStyle:    { fontFamily: 'IBM Plex Sans, sans-serif', fontSize: '0.75rem', color: '#94a3b8' },
    cursor:       { fill: 'rgba(255,255,255,0.02)' },
  },
  legend:  { fontFamily: 'IBM Plex Sans, sans-serif', fontSize: '0.72rem', color: '#475569' },
  pie:     ['#10b981','#38bdf8','#f59e0b','#8b5cf6','#f43f5e','#34d399','#fb923c','#a78bfa'],
};

/* ─── Custom Active Shape for Pie ─── */
const renderActiveShape = (props) => {
  const {
    cx, cy, innerRadius, outerRadius, startAngle, endAngle,
    fill, payload, correctCount, totalAttempts,
  } = props;

  return (
    <g>
      <Sector
        cx={cx} cy={cy}
        innerRadius={outerRadius + 4}
        outerRadius={outerRadius + 10}
        startAngle={startAngle} endAngle={endAngle}
        fill={fill} opacity={0.25}
      />
      <Sector
        cx={cx} cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius + 8}
        startAngle={startAngle} endAngle={endAngle}
        fill={fill}
        stroke={fill}
        strokeWidth={1.5}
        strokeOpacity={0.6}
      />
      <text x={cx} y={cy - 18} textAnchor="middle" fill="#f1f5f9"
        style={{ fontFamily:'Outfit,sans-serif', fontWeight:800, fontSize:'1.4rem' }}>
        {correctCount}/{totalAttempts}
      </text>
      <text x={cx} y={cy + 6} textAnchor="middle" fill="#94a3b8"
        style={{ fontFamily:'IBM Plex Sans,sans-serif', fontSize:'0.62rem', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.08em' }}>
        Correct / Total
      </text>
      <text x={cx} y={cy + 26} textAnchor="middle" fill={fill}
        style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.78rem' }}>
        {((correctCount / totalAttempts) * 100).toFixed(1)}% success
      </text>
    </g>
  );
};

/* ════════════════════════════════════════════
   COMPONENT
════════════════════════════════════════════ */
const TeacherAnalyticsDashboard = ({ teacherId, onLogout }) => {
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('week');
  const [selectedGame, setSelectedGame] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [statModal, setStatModal] = useState(null);
  const [qModal, setQModal] = useState(null);
  const [activePieIndex, setActivePieIndex] = useState(null);
  const [pieModal, setPieModal] = useState(null);
  const [teacherInfo, setTeacherInfo] = useState(null);
  
  // Radar chart state
  const [radarAxes, setRadarAxes] = useState([
    { label:'Easy',        A:0, B:0 },
    { label:'Medium',      A:0, B:0 },
    { label:'Hard',        A:0, B:0 },
    { label:'Speed',       A:0, B:0 },
    { label:'Accuracy',    A:0, B:0 },
    { label:'Consistency', A:0, B:0 },
  ]);
  const [radarEditOpen, setRadarEditOpen] = useState(false);
  const [radarDraft, setRadarDraft] = useState(null);
  
  // Analytics data state
  const [analyticsData, setAnalyticsData] = useState({
    overview: {
      totalStudents: 0,
      totalAnswers: 0,
      avgAccuracy: 0,
      totalGames: 0,
      studentTrend: 'up',
      studentTrendValue: 0,
      answersTrend: 'up',
      answersTrendValue: 0,
      accuracyTrend: 'up',
      accuracyTrendValue: 0,
      gamesTrend: 'up',
      gamesTrendValue: 0,
    },
    studentPerformance: [],
    questionAnalytics: [],
    dailyActivity: [],
    difficultyBreakdown: [],
    improvementTrends: [],
  });

  // State for detailed answer data (fetched on demand)
  const [answerDetails, setAnswerDetails] = useState({});
  const [loadingDetails, setLoadingDetails] = useState({});

  const API_BASE = process.env.REACT_APP_API_BASE || 'http://localhost:4001';

  // Fetch teacher info on mount
  useEffect(() => {
    const fetchTeacherInfo = async () => {
      try {
        const res = await fetch(`${API_BASE}/me`);
        if (res.ok) {
          const data = await res.json();
          setTeacherInfo(data.user);
        }
      } catch (err) {
        console.error('Failed to fetch teacher info:', err);
      }
    };
    fetchTeacherInfo();
  }, []);

  // Fetch all analytics data
  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        setLoading(true);
        const tId = teacherId || teacherInfo?.user_id || 1;
        
        console.log('📊 Fetching analytics for teacher:', tId);
        
        // Fetch overview analytics
        const overviewRes = await fetch(`${API_BASE}/teacher/${tId}/analytics`);
        if (!overviewRes.ok) throw new Error(`Overview fetch failed: ${overviewRes.status}`);
        const overviewData = await overviewRes.json();
        
        // Fetch student performance
        const studentsRes = await fetch(`${API_BASE}/teacher/${tId}/analytics/students`);
        if (!studentsRes.ok) throw new Error(`Students fetch failed: ${studentsRes.status}`);
        const studentData = await studentsRes.json();
        
        // Fetch question analytics
        const questionsRes = await fetch(`${API_BASE}/teacher/${tId}/analytics/questions`);
        if (!questionsRes.ok) throw new Error(`Questions fetch failed: ${questionsRes.status}`);
        const questionData = await questionsRes.json();
        
        // Fetch improvement trends
        const improvementsRes = await fetch(`${API_BASE}/teacher/${tId}/analytics/improvements`);
        if (!improvementsRes.ok) throw new Error(`Improvements fetch failed: ${improvementsRes.status}`);
        const improvementData = await improvementsRes.json();
        
        // Fetch leaderboard for additional student data
        const leaderboardRes = await fetch(`${API_BASE}/leaderboard?limit=100`);
        const leaderboardData = leaderboardRes.ok ? await leaderboardRes.json() : [];
        
        // Combine data
        setAnalyticsData({
          overview: overviewData.overview || analyticsData.overview,
          studentPerformance: studentData || [],
          questionAnalytics: questionData || [],
          dailyActivity: overviewData.dailyActivity || [],
          difficultyBreakdown: overviewData.difficultyBreakdown || [],
          improvementTrends: improvementData || [],
        });
        
        // Update radar chart values based on actual data
        updateRadarValues(questionData, studentData, leaderboardData);
        
        console.log('✅ Analytics data loaded successfully');
        setLoading(false);
      } catch (err) {
        console.error('❌ Failed to fetch analytics:', err);
        setLoading(false);
      }
    };
    
    if (teacherInfo || teacherId) {
      fetchAnalytics();
    }
  }, [timeRange, selectedGame, teacherId, teacherInfo]);

  // Update radar values based on actual data
  const updateRadarValues = (questions, students, leaderboard) => {
    if (!questions?.length || !students?.length) return;
    
    // Calculate averages by difficulty
    const easyQuestions = questions.filter(q => q.difficulty?.toLowerCase() === 'easy');
    const mediumQuestions = questions.filter(q => q.difficulty?.toLowerCase() === 'medium');
    const hardQuestions = questions.filter(q => q.difficulty?.toLowerCase() === 'hard');
    
    const easyAvg = easyQuestions.length ? 
      easyQuestions.reduce((sum, q) => sum + (q.successRate || 0), 0) / easyQuestions.length : 70;
    const mediumAvg = mediumQuestions.length ? 
      mediumQuestions.reduce((sum, q) => sum + (q.successRate || 0), 0) / mediumQuestions.length : 60;
    const hardAvg = hardQuestions.length ? 
      hardQuestions.reduce((sum, q) => sum + (q.successRate || 0), 0) / hardQuestions.length : 45;
    
    // Calculate top student values (max of each category)
    const topEasy = Math.min(150, easyAvg * 1.3);
    const topMedium = Math.min(150, mediumAvg * 1.2);
    const topHard = Math.min(150, hardAvg * 1.1);
    
    // Speed (inverse of avg time - lower time is better)
    const avgTime = students.reduce((sum, s) => sum + (s.avgTime || 5), 0) / students.length;
    const speedAvg = Math.min(150, 150 - (avgTime * 5));
    const topSpeed = Math.min(150, speedAvg * 1.2);
    
    // Accuracy
    const accuracyAvg = students.reduce((sum, s) => sum + (s.accuracy || 70), 0) / students.length;
    const topAccuracy = Math.min(150, accuracyAvg * 1.2);
    
    // Consistency (based on games played vs accuracy variance - simplified)
    const consistencyAvg = Math.min(150, accuracyAvg * 0.9);
    const topConsistency = Math.min(150, accuracyAvg * 1.1);
    
    setRadarAxes([
      { label: 'Easy',        A: Math.round(topEasy), B: Math.round(easyAvg) },
      { label: 'Medium',      A: Math.round(topMedium), B: Math.round(mediumAvg) },
      { label: 'Hard',        A: Math.round(topHard), B: Math.round(hardAvg) },
      { label: 'Speed',       A: Math.round(topSpeed), B: Math.round(speedAvg) },
      { label: 'Accuracy',    A: Math.round(topAccuracy), B: Math.round(accuracyAvg) },
      { label: 'Consistency', A: Math.round(topConsistency), B: Math.round(consistencyAvg) },
    ]);
  };

  // Fetch detailed answers for a specific question
  const fetchQuestionDetails = async (questionId, type) => {
    if (loadingDetails[questionId]) return;
    
    setLoadingDetails(prev => ({ ...prev, [questionId]: true }));
    
    try {
      // Fetch all answers for this question
      const res = await fetch(`${API_BASE}/teacher/analytics/question/${questionId}/answers`);
      if (res.ok) {
        const data = await res.json();
        setAnswerDetails(prev => ({
          ...prev,
          [questionId]: data
        }));
      }
    } catch (err) {
      console.error(`Failed to fetch details for question ${questionId}:`, err);
    } finally {
      setLoadingDetails(prev => ({ ...prev, [questionId]: false }));
    }
  };

  // Fetch student's detailed answers
  const fetchStudentAnswers = async (studentId, type) => {
    if (loadingDetails[`student_${studentId}`]) return;
    
    setLoadingDetails(prev => ({ ...prev, [`student_${studentId}`]: true }));
    
    try {
      const res = await fetch(`${API_BASE}/user/${studentId}/answers?type=${type}`);
      if (res.ok) {
        const data = await res.json();
        setAnswerDetails(prev => ({
          ...prev,
          [`student_${studentId}_${type}`]: data
        }));
      }
    } catch (err) {
      console.error(`Failed to fetch answers for student ${studentId}:`, err);
    } finally {
      setLoadingDetails(prev => ({ ...prev, [`student_${studentId}`]: false }));
    }
  };

  /* ── Actions ── */
  const exportToExcel = () => {
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(
      analyticsData.studentPerformance.map(s => ({
        'Student Name': s.name, 
        'Email': s.email, 
        'Total Score': s.totalScore,
        'Questions Attempted': s.attempted,
        'Correct Answers': s.correct,
        'Wrong Answers': s.wrong,
        'Accuracy (%)': s.accuracy?.toFixed(2),
        'Avg Time (s)': s.avgTime?.toFixed(2), 
        'Games Played': s.gamesPlayed,
      }))
    );
    XLSX.utils.book_append_sheet(wb, sheet, 'Student Performance');
    saveAs(new Blob([XLSX.write(wb, { bookType:'xlsx', type:'array' })], { type:'application/octet-stream' }),
      `analytics-${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const openModal = async (student, type) => {
    await fetchStudentAnswers(student.id, type);
    const answers = answerDetails[`student_${student.id}_${type}`] || [];
    setModal({ student, type, questions: answers });
  };
  
  const closeModal = () => setModal(null);
  
  const openStatModal = type => setStatModal({ type });
  const closeStatModal = () => setStatModal(null);
  
  const openQModal = async (question, type) => {
    await fetchQuestionDetails(question.id, type);
    const students = answerDetails[question.id]?.filter(s => 
      type === 'correct' ? s.is_correct : !s.is_correct
    ) || [];
    setQModal({ question, type, students });
  };
  
  const closeQModal = () => setQModal(null);

  const openPieModal = async (questionData) => {
    await fetchQuestionDetails(questionData.id);
    const allStudents = answerDetails[questionData.id] || [];
    const correctStudents = allStudents.filter(s => s.is_correct);
    const wrongStudents = allStudents.filter(s => !s.is_correct);
    setPieModal({ question: questionData, allStudents, correctStudents, wrongStudents });
  };
  
  const closePieModal = () => setPieModal(null);

  const openRadarEdit = () => {
    setRadarDraft(radarAxes.map(a => ({ ...a })));
    setRadarEditOpen(true);
  };
  
  const closeRadarEdit = () => { 
    setRadarEditOpen(false); 
    setRadarDraft(null); 
  };
  
  const saveRadarEdit = () => { 
    setRadarAxes(radarDraft); 
    closeRadarEdit(); 
  };

  const filteredStudents = analyticsData.studentPerformance.filter(s =>
    s.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  /* ══════════════════════════════════════════
     OVERVIEW CARDS
  ══════════════════════════════════════════ */
  const renderOverviewCards = () => {
    const o = analyticsData.overview;
    const cards = [
      { 
        label: 'Total Students',     
        value: o.totalStudents || 0,              
        icon: <FaUsers/>,        
        cls: 'emerald', 
        accent: '#10b981', 
        trend: o.studentTrend,  
        tv: o.studentTrendValue  
      },
      { 
        label: 'Questions Answered', 
        value: o.totalAnswers || 0,               
        icon: <FaCheckCircle/>,  
        cls: 'sky',     
        accent: '#38bdf8', 
        trend: o.answersTrend,  
        tv: o.answersTrendValue  
      },
      { 
        label: 'Avg Accuracy',       
        value: `${(o.avgAccuracy || 0).toFixed(1)}%`, 
        icon: <FaChartLine/>, 
        cls: 'gold',    
        accent: '#f59e0b', 
        trend: o.accuracyTrend, 
        tv: o.accuracyTrendValue 
      },
      { 
        label: 'Games Played',       
        value: o.totalGames || 0,                 
        icon: <FaGraduationCap/>,
        cls: 'violet',  
        accent: '#8b5cf6', 
        trend: o.gamesTrend,    
        tv: o.gamesTrendValue    
      },
    ];
    
    return (
      <div className={styles.cardsGrid}>
        {cards.map((c, i) => (
          <div key={i} className={styles.statCard} style={{'--accent-color': c.accent}}>
            <div className={styles.cardIconWrap}>
              <div className={`${styles.cardIcon} ${styles[c.cls]}`}>{c.icon}</div>
              <span className={styles.cardIconLabel}>{c.label}</span>
            </div>
            <div className={styles.cardValue}>{c.value}</div>
            {c.trend && (
              <span className={`${styles.cardTrend} ${styles[c.trend]}`}>
                {c.trend === 'up' ? <FaArrowUp style={{fontSize:'0.6rem'}}/> : <FaArrowDown style={{fontSize:'0.6rem'}}/>}
                {c.tv}% vs last period
              </span>
            )}
          </div>
        ))}
      </div>
    );
  };

  /* ══════════════════════════════════════════
     CHARTS
  ══════════════════════════════════════════ */
  const renderPerformanceChart = () => (
    <div className={styles.chartCard}>
      <h3 className={styles.chartTitle}><FaChartLine/> Student Performance Overview</h3>
      <ResponsiveContainer width="100%" height={360}>
        <ComposedChart data={analyticsData.studentPerformance.slice(0,10)} margin={{top:10,right:40,left:0,bottom:55}}>
          <defs>
            <linearGradient id="scoreBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor="#10b981" stopOpacity={0.9}/>
              <stop offset="100%" stopColor="#059669" stopOpacity={0.5}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART.grid} vertical={false}/>
          <XAxis dataKey="name" angle={-40} textAnchor="end" height={55} stroke={CHART.axis}
            tick={{fill:'#475569', fontSize:11, fontFamily:'IBM Plex Sans'}}/>
          <YAxis yAxisId="l" stroke={CHART.axis} tick={{fill:'#475569',fontSize:10}} axisLine={false} tickLine={false}
            label={{value:'Score', angle:-90, position:'insideLeft', fill:'#334155', fontSize:10, fontFamily:'IBM Plex Sans', dx:-4}}/>
          <YAxis yAxisId="r" orientation="right" stroke="#38bdf8" tick={{fill:'#38bdf8',fontSize:10}} axisLine={false} tickLine={false}
            domain={[0,100]} tickFormatter={v => v + '%'}
            label={{value:'Accuracy %', angle:90, position:'insideRight', fill:'#38bdf8', fontSize:10, fontFamily:'IBM Plex Sans', dx:16}}/>
          <Tooltip
            {...CHART.tooltip}
            formatter={(value, name) => {
              if (name === 'Accuracy %') return [value.toFixed(1) + '%', name];
              return [value, name];
            }}
          />
          <Legend wrapperStyle={CHART.legend}/>
          <Bar yAxisId="l" dataKey="totalScore" fill="url(#scoreBar)" name="Score" radius={[3,3,0,0]} maxBarSize={28}/>
          <Scatter yAxisId="l" dataKey="gamesPlayed" fill="#f59e0b" name="Games" r={5}/>
          <Line
            yAxisId="r"
            type="monotone"
            dataKey="accuracy"
            stroke="#38bdf8"
            strokeWidth={2.5}
            name="Accuracy %"
            dot={{ fill:'#38bdf8', r:4, strokeWidth:2, stroke:'#0f172a' }}
            activeDot={{ fill:'#38bdf8', r:6, strokeWidth:2, stroke:'#0f172a' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );

  const renderPieChart = () => {
    const qa = analyticsData.questionAnalytics;
    const data = qa.map(q => ({
      id:            q.id,
      name:          q.text?.length > 26 ? q.text.slice(0,26)+'…' : q.text || 'Unknown',
      fullText:      q.text || 'Unknown',
      value:         q.successRate || 0,
      correctCount:  q.correctCount || 0,
      totalAttempts: q.totalAttempts || 0,
      wrongCount:    q.wrongCount || 0,
      difficulty:    q.difficulty || 'Medium',
      avgTime:       q.avgTime || 0,
    })).slice(0,8);

    const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, index }) => {
      const RADIAN = Math.PI / 180;
      const radius = outerRadius + 28;
      const x = cx + radius * Math.cos(-midAngle * RADIAN);
      const y = cy + radius * Math.sin(-midAngle * RADIAN);
      const d = data[index];
      return (
        <text
          x={x} y={y}
          textAnchor={x > cx ? 'start' : 'end'}
          dominantBaseline="central"
          style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.72rem', fill: CHART.pie[index % CHART.pie.length] }}
        >
          {d.correctCount}/{d.totalAttempts}
        </text>
      );
    };

    const CustomTooltip = ({ active, payload }) => {
      if (!active || !payload?.length) return null;
      const d = payload[0].payload;
      return (
        <div style={{
          background:'#161b26', border:'1px solid rgba(255,255,255,0.09)',
          borderRadius:8, padding:'0.7rem 1rem',
          boxShadow:'0 16px 48px rgba(0,0,0,0.55)',
          fontFamily:'IBM Plex Sans,sans-serif', minWidth:200,
        }}>
          <p style={{ color:'#f1f5f9', fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.8rem', marginBottom:6 }}>
            {d.fullText}
          </p>
          <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
            <span style={{ fontSize:'0.72rem', color:'#94a3b8' }}>
              ✅ Correct: <strong style={{color:'#10b981'}}>{d.correctCount}</strong> / {d.totalAttempts} students
            </span>
            <span style={{ fontSize:'0.72rem', color:'#94a3b8' }}>
              ❌ Wrong: <strong style={{color:'#f43f5e'}}>{d.wrongCount}</strong>
            </span>
            <span style={{ fontSize:'0.72rem', color:'#94a3b8' }}>
              🎯 Success: <strong style={{color: CHART.pie[data.findIndex(x=>x.id===d.id) % CHART.pie.length]}}>{d.value.toFixed(1)}%</strong>
            </span>
            <span style={{ fontSize:'0.68rem', color:'#475569', marginTop:2, fontStyle:'italic' }}>
              Click to view student breakdown
            </span>
          </div>
        </div>
      );
    };

    return (
      <div className={styles.chartCard}>
        <h3 className={styles.chartTitle}><FaChartPie/> Question Success Rates</h3>
        <p style={{ fontSize:'0.68rem', color:'#475569', marginTop:'-0.75rem', marginBottom:'0.75rem', fontStyle:'italic' }}>
          Labels show correct/total · Click any slice for student breakdown
        </p>
        <div className={styles.pieChartContainer}>
          <ResponsiveContainer width="100%" height={320}>
            <PieChart>
              <Pie
                data={data}
                cx="50%" cy="50%"
                innerRadius={62}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
                activeIndex={activePieIndex}
                activeShape={(props) =>
                  renderActiveShape({
                    ...props,
                    correctCount: data[props.index]?.correctCount,
                    totalAttempts: data[props.index]?.totalAttempts,
                  })
                }
                label={renderCustomLabel}
                labelLine={{ stroke:'#334155', strokeWidth:1 }}
                onMouseEnter={(_, index) => setActivePieIndex(index)}
                onMouseLeave={() => setActivePieIndex(null)}
                onClick={(_, index) => openPieModal(analyticsData.questionAnalytics[index])}
                style={{ cursor: 'pointer' }}
              >
                {data.map((_, i) => (
                  <Cell
                    key={i}
                    fill={CHART.pie[i % CHART.pie.length]}
                    stroke="transparent"
                    opacity={activePieIndex !== null && activePieIndex !== i ? 0.55 : 1}
                  />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={CHART.legend}/>
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const renderDifficultyChart = () => (
    <div className={styles.chartCard}>
      <h3 className={styles.chartTitle}>Performance by Difficulty</h3>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={analyticsData.difficultyBreakdown} layout="vertical"
          margin={{top:5,right:30,left:10,bottom:5}}>
          <defs>
            <linearGradient id="cGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#059669"/><stop offset="100%" stopColor="#34d399"/>
            </linearGradient>
            <linearGradient id="wGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#be123c"/><stop offset="100%" stopColor="#f43f5e"/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART.grid} horizontal={false}/>
          <XAxis type="number" stroke={CHART.axis} tick={{fill:'#475569',fontSize:10}} axisLine={false} tickLine={false}/>
          <YAxis dataKey="difficulty" type="category" stroke={CHART.axis}
            tick={{fill:'#94a3b8',fontSize:12,fontWeight:600,fontFamily:'Outfit'}}
            width={55} axisLine={false} tickLine={false}/>
          <Tooltip {...CHART.tooltip}/>
          <Legend wrapperStyle={CHART.legend}/>
          <Bar dataKey="correct" fill="url(#cGrad)" name="Correct" stackId="a" radius={[0,0,0,0]}/>
          <Bar dataKey="wrong"   fill="url(#wGrad)" name="Wrong"   stackId="a" radius={[0,3,3,0]}/>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );

  const renderActivityChart = () => (
    <div className={styles.chartCard}>
      <h3 className={styles.chartTitle}><FaCalendarAlt/> Daily Activity</h3>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={analyticsData.dailyActivity} margin={{top:5,right:10,left:0,bottom:5}}>
          <defs>
            <linearGradient id="aGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"  stopColor="#10b981" stopOpacity={0.2}/>
              <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
            </linearGradient>
            <linearGradient id="cAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"  stopColor="#38bdf8" stopOpacity={0.25}/>
              <stop offset="95%" stopColor="#38bdf8" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART.grid} vertical={false}/>
          <XAxis dataKey="date" stroke={CHART.axis} tick={{fill:'#475569',fontSize:11}} axisLine={false} tickLine={false}/>
          <YAxis stroke={CHART.axis} tick={{fill:'#475569',fontSize:10}} axisLine={false} tickLine={false}/>
          <Tooltip {...CHART.tooltip}/>
          <Legend wrapperStyle={CHART.legend}/>
          <Area type="monotone" dataKey="answers" stroke="#10b981" strokeWidth={2}
            fill="url(#aGrad)" name="Total" dot={false}/>
          <Area type="monotone" dataKey="correct" stroke="#38bdf8" strokeWidth={2}
            fill="url(#cAreaGrad)" name="Correct" dot={false}/>
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );

  const renderRadarChart = () => {
    const data = radarAxes.map(a => ({ s: a.label, A: a.A, B: a.B }));
    return (
      <>
        <div className={styles.chartCard} style={{ position:'relative' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'1.25rem' }}>
            <h3 className={styles.chartTitle} style={{ margin:0 }}>Performance Radar</h3>
            <button
              onClick={openRadarEdit}
              style={{
                display:'flex', alignItems:'center', gap:'0.35rem',
                background:'rgba(139,92,246,0.1)', border:'1px solid rgba(139,92,246,0.25)',
                color:'#8b5cf6', borderRadius:6, padding:'0.3rem 0.7rem',
                fontSize:'0.7rem', fontWeight:600, fontFamily:'IBM Plex Sans,sans-serif',
                cursor:'pointer', transition:'all 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.background='rgba(139,92,246,0.2)'; e.currentTarget.style.borderColor='rgba(139,92,246,0.5)'; }}
              onMouseLeave={e => { e.currentTarget.style.background='rgba(139,92,246,0.1)'; e.currentTarget.style.borderColor='rgba(139,92,246,0.25)'; }}
            >
              <FaCog style={{ fontSize:'0.65rem' }}/> Customize Axes
            </button>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
              <PolarGrid stroke="rgba(255,255,255,0.05)"/>
              <PolarAngleAxis dataKey="s" stroke={CHART.axis} tick={{ fill:'#475569', fontSize:10, fontFamily:'IBM Plex Sans' }}/>
              <PolarRadiusAxis angle={30} domain={[0,150]} stroke={CHART.axis}
                tick={{ fill:'#334155', fontSize:8 }} tickCount={4}/>
              <Radar name="Top Student" dataKey="A" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={1.5}/>
              <Radar name="Average"     dataKey="B" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.1}  strokeWidth={1.5}/>
              <Legend wrapperStyle={CHART.legend}/>
              <Tooltip {...CHART.tooltip}/>
            </RadarChart>
          </ResponsiveContainer>
        </div>

        {/* Radar Edit Modal */}
        {radarEditOpen && radarDraft && (
          <div className={styles.modalOverlay} onClick={closeRadarEdit}>
            <div className={styles.modalBox} style={{ maxWidth:560 }} onClick={e => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <div>
                  <h2 className={styles.modalTitle} style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                    <FaCog style={{ color:'#8b5cf6', fontSize:'0.9rem' }}/> Customize Radar Axes
                  </h2>
                  <p className={styles.modalSubtitle}>Edit axis labels and values for Top Student (A) and Average (B)</p>
                </div>
                <button className={styles.modalClose} onClick={closeRadarEdit}><FaTimes/></button>
              </div>

              <div style={{ padding:'1.25rem 1.75rem', display:'flex', flexDirection:'column', gap:'0.75rem' }}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 90px 90px', gap:'0.5rem', marginBottom:'0.25rem' }}>
                  <span style={{ fontSize:'0.6rem', color:'#475569', textTransform:'uppercase', letterSpacing:'0.1em', fontWeight:700, fontFamily:'IBM Plex Sans,sans-serif' }}>Axis Label</span>
                  <span style={{ fontSize:'0.6rem', color:'#10b981', textTransform:'uppercase', letterSpacing:'0.1em', fontWeight:700, textAlign:'center', fontFamily:'IBM Plex Sans,sans-serif' }}>Top Student</span>
                  <span style={{ fontSize:'0.6rem', color:'#f59e0b', textTransform:'uppercase', letterSpacing:'0.1em', fontWeight:700, textAlign:'center', fontFamily:'IBM Plex Sans,sans-serif' }}>Average</span>
                </div>

                {radarDraft.map((axis, i) => (
                  <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr 90px 90px', gap:'0.5rem', alignItems:'center' }}>
                    <div style={{ position:'relative' }}>
                      <span style={{
                        position:'absolute', left:'0.6rem', top:'50%', transform:'translateY(-50%)',
                        fontSize:'0.65rem', fontWeight:700, color:'#475569', fontFamily:'Outfit,sans-serif',
                        width:16, textAlign:'center',
                      }}>{i+1}</span>
                      <input
                        type="text"
                        value={axis.label}
                        maxLength={20}
                        onChange={e => {
                          const d = [...radarDraft];
                          d[i] = { ...d[i], label: e.target.value };
                          setRadarDraft(d);
                        }}
                        style={{
                          width:'100%', background:'rgba(255,255,255,0.04)', color:'#f1f5f9',
                          border:'1px solid rgba(255,255,255,0.08)', borderRadius:6,
                          padding:'0.5rem 0.6rem 0.5rem 1.75rem',
                          fontFamily:'IBM Plex Sans,sans-serif', fontSize:'0.82rem', fontWeight:500,
                          outline:'none', transition:'border-color 0.15s',
                        }}
                        onFocus={e => e.target.style.borderColor = 'rgba(139,92,246,0.5)'}
                        onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
                      />
                    </div>
                    <input
                      type="number"
                      min={0} max={150}
                      value={axis.A}
                      onChange={e => {
                        const d = [...radarDraft];
                        d[i] = { ...d[i], A: Math.min(150, Math.max(0, Number(e.target.value))) };
                        setRadarDraft(d);
                      }}
                      style={{
                        width:'100%', background:'rgba(16,185,129,0.07)', color:'#10b981',
                        border:'1px solid rgba(16,185,129,0.18)', borderRadius:6,
                        padding:'0.5rem 0.5rem', textAlign:'center',
                        fontFamily:'Outfit,sans-serif', fontSize:'0.85rem', fontWeight:700,
                        outline:'none', transition:'border-color 0.15s',
                      }}
                      onFocus={e => e.target.style.borderColor = 'rgba(16,185,129,0.5)'}
                      onBlur={e => e.target.style.borderColor = 'rgba(16,185,129,0.18)'}
                    />
                    <input
                      type="number"
                      min={0} max={150}
                      value={axis.B}
                      onChange={e => {
                        const d = [...radarDraft];
                        d[i] = { ...d[i], B: Math.min(150, Math.max(0, Number(e.target.value))) };
                        setRadarDraft(d);
                      }}
                      style={{
                        width:'100%', background:'rgba(245,158,11,0.07)', color:'#f59e0b',
                        border:'1px solid rgba(245,158,11,0.18)', borderRadius:6,
                        padding:'0.5rem 0.5rem', textAlign:'center',
                        fontFamily:'Outfit,sans-serif', fontSize:'0.85rem', fontWeight:700,
                        outline:'none', transition:'border-color 0.15s',
                      }}
                      onFocus={e => e.target.style.borderColor = 'rgba(245,158,11,0.5)'}
                      onBlur={e => e.target.style.borderColor = 'rgba(245,158,11,0.18)'}
                    />
                  </div>
                ))}

                <p style={{ fontSize:'0.62rem', color:'#2d3a4a', fontStyle:'italic', marginTop:'0.25rem', fontFamily:'IBM Plex Sans,sans-serif' }}>
                  Values range: 0 – 150
                </p>
              </div>

              <div style={{
                padding:'0.875rem 1.75rem',
                borderTop:'1px solid rgba(255,255,255,0.06)',
                display:'flex', justifyContent:'flex-end', gap:'0.625rem',
                background:'rgba(255,255,255,0.01)',
              }}>
                <button onClick={closeRadarEdit} style={{
                  background:'rgba(255,255,255,0.04)', color:'#94a3b8',
                  border:'1px solid rgba(255,255,255,0.08)', borderRadius:6,
                  padding:'0.5rem 1.125rem', fontFamily:'IBM Plex Sans,sans-serif',
                  fontSize:'0.8rem', fontWeight:600, cursor:'pointer',
                  transition:'all 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                >
                  Cancel
                </button>
                <button onClick={saveRadarEdit} style={{
                  background:'rgba(139,92,246,0.15)', color:'#a78bfa',
                  border:'1px solid rgba(139,92,246,0.35)', borderRadius:6,
                  padding:'0.5rem 1.25rem', fontFamily:'IBM Plex Sans,sans-serif',
                  fontSize:'0.8rem', fontWeight:700, cursor:'pointer',
                  display:'flex', alignItems:'center', gap:'0.4rem',
                  transition:'all 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background='rgba(139,92,246,0.25)'; e.currentTarget.style.borderColor='rgba(139,92,246,0.6)'; }}
                onMouseLeave={e => { e.currentTarget.style.background='rgba(139,92,246,0.15)'; e.currentTarget.style.borderColor='rgba(139,92,246,0.35)'; }}
                >
                  <FaSave style={{ fontSize:'0.7rem' }}/> Apply Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  /* ══════════════════════════════════════════
     QUICK STATS
  ══════════════════════════════════════════ */
  const renderQuickStats = () => {
    const qa = analyticsData.questionAnalytics;
    const sp = analyticsData.studentPerformance;
    const it = analyticsData.improvementTrends;
    
    const hardest = [...qa].sort((a,b)=> (a.successRate || 0) - (b.successRate || 0))[0];
    const easiest = [...qa].sort((a,b)=> (b.successRate || 0) - (a.successRate || 0))[0];
    const active = [...sp].sort((a,b)=> (b.gamesPlayed || 0) - (a.gamesPlayed || 0))[0];
    const improved = it[0] || { name: 'N/A', improvement: 0 };

    const items = [
      { 
        type:'hardest',  
        label:'Hardest Question',   
        icon:<FaFire style={{color:'#f43f5e',marginRight:5,fontSize:'0.7rem'}}/>, 
        value: hardest?.text?.slice(0,34) + '…' || 'No data',  
        sub: `${hardest?.successRate?.toFixed(1) || 0}% success`,  
        accent:'#f43f5e' 
      },
      { 
        type:'easiest',  
        label:'Easiest Question',    
        icon:<FaLeaf style={{color:'#10b981',marginRight:5,fontSize:'0.7rem'}}/>, 
        value: easiest?.text?.slice(0,34) + '…' || 'No data',  
        sub: `${easiest?.successRate?.toFixed(1) || 0}% success`,  
        accent:'#10b981' 
      },
      { 
        type:'active',   
        label:'Most Active Student', 
        icon:<FaBolt style={{color:'#f59e0b',marginRight:5,fontSize:'0.7rem'}}/>, 
        value: active?.name || 'No data',                    
        sub: `${active?.gamesPlayed || 0} games played`,          
        accent:'#f59e0b' 
      },
      { 
        type:'improved', 
        label:'Most Improved',       
        icon:<FaTrophy style={{color:'#8b5cf6',marginRight:5,fontSize:'0.7rem'}}/>, 
        value: improved?.name || 'No data',                   
        sub: `+${improved?.improvement || 0} points`,            
        accent:'#8b5cf6' 
      },
    ];

    return (
      <div className={styles.statsCard}>
        <h3 className={styles.chartTitle}>Quick Stats</h3>
        <div className={styles.quickStats}>
          {items.map(item => (
            <button key={item.type}
              className={`${styles.statItem} ${styles.statItemClickable}`}
              style={{ borderLeftColor: item.accent }}
              onClick={() => openStatModal(item.type)}>
              <span className={styles.statLabel}>
                <span style={{display:'flex',alignItems:'center'}}>{item.icon}{item.label}</span>
                <span className={styles.clickHint}>View all →</span>
              </span>
              <span className={styles.statValue}>{item.value}</span>
              <span className={styles.statSubValue} style={{color:item.accent}}>{item.sub}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  /* ══════════════════════════════════════════
     STUDENT TABLE
  ══════════════════════════════════════════ */
  const renderStudentTable = () => (
    <div className={styles.tableCard}>
      <div className={styles.tableHeader}>
        <h3 className={styles.chartTitle}>Student Performance</h3>
        <div className={styles.searchWrapper}>
          <FaSearch className={styles.searchIcon}/>
          <input type="text" placeholder="Search students…" value={searchQuery}
            onChange={e=>setSearchQuery(e.target.value)} className={styles.searchInput}/>
          {searchQuery && <button className={styles.searchClear} onClick={()=>setSearchQuery('')}><FaTimes/></button>}
        </div>
      </div>
      {filteredStudents.length === 0
        ? <div className={styles.noResults}>No students found matching "{searchQuery}"</div>
        : (
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Rank</th><th>Student</th><th>Email</th><th>Score</th>
                  <th>Attempted</th><th>Correct</th><th>Wrong</th>
                  <th>Accuracy</th><th>Avg Time</th><th>Games</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s, idx) => {
                  const isLoading = loadingDetails[`student_${s.id}`];
                  return (
                    <tr key={s.id}>
                      <td>
                        {idx < 3
                          ? <FaStar className={styles.starIcon}/>
                          : <span style={{color:'#2d3a4a',fontWeight:700,fontFamily:'Outfit',fontSize:'0.8rem'}}>#{idx+1}</span>
                        }
                      </td>
                      <td className={styles['font-semibold']}>{s.name}</td>
                      <td className={styles['text-gray-400']}>{s.email}</td>
                      <td style={{color:'#a78bfa',fontWeight:700,fontFamily:'Outfit',fontSize:'0.95rem'}}>{s.totalScore}</td>
                      <td>{s.attempted || 0}</td>
                      <td>
                        <button 
                          className={styles.answerBtn} 
                          style={{color:'#10b981'}}
                          onClick={() => openModal(s,'correct')}
                          disabled={isLoading || !s.correct}
                        >
                          <FaCheck style={{fontSize:'0.6rem'}}/>{s.correct || 0}
                          {isLoading && '...'}
                        </button>
                      </td>
                      <td>
                        <button 
                          className={styles.answerBtn} 
                          style={{color:'#f43f5e'}}
                          onClick={() => openModal(s,'wrong')}
                          disabled={isLoading || !s.wrong}
                        >
                          <FaTimesCircle style={{fontSize:'0.6rem'}}/>{s.wrong || 0}
                          {isLoading && '...'}
                        </button>
                      </td>
                      <td>
                        <div className={styles.accuracyBar}>
                          <div className={styles.accuracyFill} style={{width:`${s.accuracy || 0}%`}}/>
                          <span>{(s.accuracy || 0).toFixed(1)}%</span>
                        </div>
                      </td>
                      <td style={{color:'#38bdf8',fontWeight:500}}>{s.avgTime?.toFixed(1) || 0}s</td>
                      <td style={{color:'#f59e0b',fontWeight:600,fontFamily:'Outfit'}}>{s.gamesPlayed || 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      }
    </div>
  );

  /* ══════════════════════════════════════════
     QUESTION TABLE
  ══════════════════════════════════════════ */
  const renderQuestionTable = () => (
    <div className={styles.tableCard}>
      <h3 className={styles.chartTitle}>Question Analysis</h3>
      <div className={styles.tableContainer}>
        <table className={styles.dataTable}>
          <thead>
            <tr>
              <th>ID</th><th>Question</th><th>Difficulty</th>
              <th>Attempted</th><th>Correct</th><th>Wrong</th>
              <th>Success Rate</th><th>Avg Time</th>
            </tr>
          </thead>
          <tbody>
            {analyticsData.questionAnalytics.map((q,i) => {
              const isLoading = loadingDetails[q.id];
              return (
                <tr key={q.id || i}>
                  <td style={{color:'#2d3a4a',fontWeight:700,fontFamily:'Outfit'}}>#{q.id}</td>
                  <td className={styles.truncate} style={{maxWidth:240}}>{q.text || 'Unknown'}</td>
                  <td><span className={`${styles.difficultyBadge} ${styles[q.difficulty?.toLowerCase()] || ''}`}>{q.difficulty || 'Medium'}</span></td>
                  <td>{q.totalAttempts || 0}</td>
                  <td>
                    <button 
                      className={styles.answerBtn} 
                      style={{color:'#10b981'}}
                      onClick={() => openQModal(q, 'correct')}
                      title={`See ${q.correctCount || 0} students who answered correctly`}
                      disabled={isLoading || !q.correctCount}
                    >
                      <FaCheck style={{fontSize:'0.6rem'}}/>{q.correctCount || 0}
                      {isLoading && '...'}
                    </button>
                  </td>
                  <td>
                    <button
                      className={styles.answerBtn}
                      style={{color: q.wrongCount === 0 ? '#2d3a4a' : '#f43f5e', cursor: q.wrongCount === 0 ? 'default' : 'pointer'}}
                      onClick={() => q.wrongCount > 0 && openQModal(q, 'wrong')}
                      title={q.wrongCount > 0 ? `See ${q.wrongCount} students who answered wrong` : 'No wrong answers'}
                      disabled={isLoading || !q.wrongCount}
                    >
                      <FaTimesCircle style={{fontSize:'0.6rem'}}/>{q.wrongCount || 0}
                      {isLoading && '...'}
                    </button>
                  </td>
                  <td>
                    <div className={styles.progressBar}>
                      <div className={styles.progressFill} style={{width:`${q.successRate || 0}%`}}/>
                      <span>{(q.successRate || 0).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td style={{color:'#38bdf8',fontWeight:500}}>{q.avgTime?.toFixed(1) || 0}s</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  /* ══════════════════════════════════════════
     PIE SLICE DETAIL MODAL
  ══════════════════════════════════════════ */
  const renderPieModal = () => {
    if (!pieModal) return null;
    const { question, correctStudents, wrongStudents } = pieModal;
    const successRate = question.totalAttempts > 0 
      ? ((question.correctCount / question.totalAttempts) * 100).toFixed(1)
      : 0;
    const color = CHART.pie[analyticsData.questionAnalytics.findIndex(q => q.id === question.id) % CHART.pie.length] || '#10b981';

    return (
      <div className={styles.modalOverlay} onClick={closePieModal}>
        <div className={styles.modalBox} style={{ maxWidth: 700 }} onClick={e => e.stopPropagation()}>

          <div className={styles.modalHeader}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display:'flex', alignItems:'center', gap:'0.625rem', marginBottom:'0.5rem', flexWrap:'wrap' }}>
                <span style={{
                  display:'inline-flex', alignItems:'center', justifyContent:'center',
                  padding:'0.25rem 0.75rem', borderRadius:20,
                  background: `${color}22`, border:`1px solid ${color}55`,
                  fontFamily:'Outfit,sans-serif', fontWeight:800, fontSize:'1.1rem', color,
                  letterSpacing:'-0.02em',
                }}>
                  {question.correctCount || 0}/{question.totalAttempts || 0}
                </span>
                <span style={{
                  padding:'0.15rem 0.55rem', borderRadius:4,
                  background:`${color}18`, color, border:`1px solid ${color}40`,
                  fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.78rem',
                }}>
                  {successRate}% success
                </span>
                <span className={`${styles.difficultyBadge} ${styles[question.difficulty?.toLowerCase()] || ''}`}>
                  {question.difficulty || 'Medium'}
                </span>
              </div>
              <h2 className={styles.modalTitle} style={{ margin:0, fontSize:'1rem', lineHeight:1.4 }}>
                {question.text || 'Unknown Question'}
              </h2>
            </div>
            <button className={styles.modalClose} onClick={closePieModal}><FaTimes/></button>
          </div>

          <div style={{
            display:'flex', gap:'1.5rem', padding:'0.875rem 1.75rem',
            background:'rgba(255,255,255,0.015)',
            borderBottom:'1px solid rgba(255,255,255,0.06)',
          }}>
            <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
              <span style={{ fontSize:'0.6rem', color:'#475569', textTransform:'uppercase', letterSpacing:'0.08em', fontWeight:600 }}>Total Attempted</span>
              <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, color:'#f1f5f9', fontSize:'1.1rem' }}>{question.totalAttempts || 0}</span>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
              <span style={{ fontSize:'0.6rem', color:'#475569', textTransform:'uppercase', letterSpacing:'0.08em', fontWeight:600 }}>Answered Correct</span>
              <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, color:'#10b981', fontSize:'1.1rem' }}>{question.correctCount || 0}</span>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
              <span style={{ fontSize:'0.6rem', color:'#475569', textTransform:'uppercase', letterSpacing:'0.08em', fontWeight:600 }}>Answered Wrong</span>
              <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, color:'#f43f5e', fontSize:'1.1rem' }}>{question.wrongCount || 0}</span>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
              <span style={{ fontSize:'0.6rem', color:'#475569', textTransform:'uppercase', letterSpacing:'0.08em', fontWeight:600 }}>Avg Time</span>
              <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, color:'#38bdf8', fontSize:'1.1rem' }}>{question.avgTime?.toFixed(1) || 0}s</span>
            </div>
            <div style={{ flex:1, display:'flex', flexDirection:'column', gap:6, justifyContent:'center' }}>
              <div style={{ display:'flex', justifyContent:'space-between' }}>
                <span style={{ fontSize:'0.6rem', color:'#475569', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.08em' }}>Success Rate</span>
              </div>
              <div style={{ height:8, background:'rgba(255,255,255,0.06)', borderRadius:4, overflow:'hidden' }}>
                <div style={{
                  height:'100%', width:`${successRate}%`, borderRadius:4,
                  background:`linear-gradient(90deg, ${color}99, ${color})`,
                  transition:'width 0.6s cubic-bezier(0.4,0,0.2,1)',
                }}/>
              </div>
            </div>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', flex:1, overflow:'hidden' }}>
            <div style={{ borderRight:'1px solid rgba(255,255,255,0.06)', overflow:'hidden', display:'flex', flexDirection:'column' }}>
              <div style={{
                padding:'0.7rem 1.25rem', background:'rgba(16,185,129,0.06)',
                borderBottom:'1px solid rgba(16,185,129,0.1)',
                display:'flex', alignItems:'center', gap:'0.5rem',
              }}>
                <FaCheck style={{ color:'#10b981', fontSize:'0.65rem' }}/>
                <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.78rem', color:'#10b981' }}>
                  Correct — {correctStudents.length} student{correctStudents.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div style={{ overflowY:'auto', flex:1, maxHeight:340 }}>
                {correctStudents.length === 0 ? (
                  <div style={{ padding:'2rem', textAlign:'center', color:'#475569', fontSize:'0.8rem', fontStyle:'italic' }}>
                    No students answered correctly
                  </div>
                ) : (
                  correctStudents.map((s, i) => (
                    <div key={s.user_id || i} style={{
                      display:'flex', alignItems:'center', gap:'0.75rem',
                      padding:'0.6rem 1.25rem',
                      borderBottom:'1px solid rgba(255,255,255,0.03)',
                      transition:'background 0.12s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{
                        width:28, height:28, borderRadius:'50%', flexShrink:0,
                        background:'rgba(16,185,129,0.12)',
                        border:'1px solid rgba(16,185,129,0.25)',
                        display:'flex', alignItems:'center', justifyContent:'center',
                        fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.7rem', color:'#10b981',
                      }}>
                        {s.name?.charAt(0) || '?'}
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontFamily:'IBM Plex Sans,sans-serif', fontWeight:600, color:'#f1f5f9', fontSize:'0.82rem', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                          {s.name || 'Unknown'}
                        </div>
                        <div style={{ fontSize:'0.67rem', color:'#10b981', marginTop:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                          {s.selected_answer || 'Answered'}
                        </div>
                      </div>
                      <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.72rem', color:'#10b981', flexShrink:0 }}>
                        +{s.points_earned || 10} pts
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div style={{ overflow:'hidden', display:'flex', flexDirection:'column' }}>
              <div style={{
                padding:'0.7rem 1.25rem', background:'rgba(244,63,94,0.06)',
                borderBottom:'1px solid rgba(244,63,94,0.1)',
                display:'flex', alignItems:'center', gap:'0.5rem',
              }}>
                <FaTimesCircle style={{ color:'#f43f5e', fontSize:'0.65rem' }}/>
                <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.78rem', color:'#f43f5e' }}>
                  Wrong — {wrongStudents.length} student{wrongStudents.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div style={{ overflowY:'auto', flex:1, maxHeight:340 }}>
                {wrongStudents.length === 0 ? (
                  <div style={{ padding:'2rem', textAlign:'center', color:'#475569', fontSize:'0.8rem', fontStyle:'italic' }}>
                    All students answered correctly! 🎉
                  </div>
                ) : (
                  wrongStudents.map((s, i) => (
                    <div key={s.user_id || i} style={{
                      display:'flex', alignItems:'center', gap:'0.75rem',
                      padding:'0.6rem 1.25rem',
                      borderBottom:'1px solid rgba(255,255,255,0.03)',
                      transition:'background 0.12s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{
                        width:28, height:28, borderRadius:'50%', flexShrink:0,
                        background:'rgba(244,63,94,0.12)',
                        border:'1px solid rgba(244,63,94,0.25)',
                        display:'flex', alignItems:'center', justifyContent:'center',
                        fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.7rem', color:'#f43f5e',
                      }}>
                        {s.name?.charAt(0) || '?'}
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontFamily:'IBM Plex Sans,sans-serif', fontWeight:600, color:'#f1f5f9', fontSize:'0.82rem', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                          {s.name || 'Unknown'}
                        </div>
                        <div style={{ display:'flex', flexDirection:'column', gap:1, marginTop:1 }}>
                          <div style={{ fontSize:'0.62rem', color:'#f43f5e', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                            ✗ {s.selected_answer || 'No answer'}
                          </div>
                          <div style={{ fontSize:'0.62rem', color:'#34d399', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                            ✓ {s.correct_answer || 'Unknown'}
                          </div>
                        </div>
                      </div>
                      <span style={{ fontFamily:'Outfit,sans-serif', fontWeight:700, fontSize:'0.72rem', color:'#f43f5e', flexShrink:0 }}>
                        0 pts
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  /* ══════════════════════════════════════════
     QUESTION → STUDENTS MODAL
  ══════════════════════════════════════════ */
  const renderQModal = () => {
    if (!qModal) return null;
    const { question, type, students } = qModal;
    const isCorrect = type === 'correct';

    const sorted = isCorrect
      ? [...students].sort((a,b) => (b.totalScore || 0) - (a.totalScore || 0))
      : [...students].sort((a,b) => (a.name || '').localeCompare(b.name || ''));

    const topScore = sorted[0]?.totalScore || 1;

    return (
      <div className={styles.modalOverlay} onClick={closeQModal}>
        <div className={styles.modalBox} style={{maxWidth:680}} onClick={e => e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{display:'flex',alignItems:'center',gap:'0.625rem',marginBottom:'0.375rem'}}>
                <span style={{
                  display:'inline-flex',alignItems:'center',justifyContent:'center',
                  width:26,height:26,borderRadius:5,fontSize:'0.72rem',fontWeight:700,
                  background: isCorrect ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.15)',
                  color:       isCorrect ? '#10b981' : '#f43f5e',
                  border:`1px solid ${isCorrect ? 'rgba(16,185,129,0.3)' : 'rgba(244,63,94,0.3)'}`,
                }}>
                  {isCorrect ? <FaCheck/> : <FaTimesCircle/>}
                </span>
                <h2 className={styles.modalTitle} style={{margin:0}}>
                  {isCorrect ? 'Students Who Got It Right' : 'Students Who Got It Wrong'}
                </h2>
              </div>
              <p className={styles.modalSubtitle}>
                <strong style={{color:'#94a3b8'}}>{question.text || 'Unknown Question'}</strong>
                &nbsp;·&nbsp;
                <span className={`${styles.difficultyBadge} ${styles[question.difficulty?.toLowerCase()] || ''}`}
                  style={{fontSize:'0.6rem',padding:'0.1rem 0.4rem'}}>
                  {question.difficulty || 'Medium'}
                </span>
                &nbsp;·&nbsp;
                <span style={{color: isCorrect ? '#10b981' : '#f43f5e', fontWeight:600}}>
                  {sorted.length} student{sorted.length !== 1 ? 's' : ''}
                </span>
              </p>
            </div>
            <button className={styles.modalClose} onClick={closeQModal}><FaTimes/></button>
          </div>

          {sorted.length === 0 ? (
            <div className={styles.modalEmpty}>
              No students recorded for this answer type.
            </div>
          ) : (
            <div className={styles.modalTable}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th style={{width:40}}>#</th>
                    <th>Student</th>
                    <th>Their Answer</th>
                    {!isCorrect && <th>Correct Answer</th>}
                    <th style={{textAlign:'right'}}>Total Score</th>
                    <th style={{width:120}}>Points This Q</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((s, i) => (
                    <tr key={s.user_id || i}>
                      <td>
                        <span className={styles.rankBadge} style={{
                          background: isCorrect && i < 3 ? 'rgba(16,185,129,0.12)' : 'transparent',
                          color:       isCorrect && i < 3 ? '#10b981' : '#2d3a4a',
                          fontFamily: 'Outfit, sans-serif',
                        }}>
                          {isCorrect && i === 0 ? '🥇'
                          : isCorrect && i === 1 ? '🥈'
                          : isCorrect && i === 2 ? '🥉'
                          : `${i+1}`}
                        </span>
                      </td>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:'0.625rem'}}>
                          <div style={{
                            width:30,height:30,borderRadius:'50%',flexShrink:0,
                            background: isCorrect ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.12)',
                            border:`1px solid ${isCorrect ? 'rgba(16,185,129,0.25)' : 'rgba(244,63,94,0.2)'}`,
                            display:'flex',alignItems:'center',justifyContent:'center',
                            fontFamily:'Outfit,sans-serif',fontWeight:700,fontSize:'0.75rem',
                            color: isCorrect ? '#10b981' : '#f43f5e',
                          }}>
                            {s.name?.charAt(0).toUpperCase() || '?'}
                          </div>
                          <span style={{fontWeight:600,color:'#f1f5f9',fontFamily:'IBM Plex Sans,sans-serif'}}>
                            {s.name || 'Unknown'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span style={{
                          display:'inline-flex',alignItems:'center',gap:'0.35rem',
                          color: isCorrect ? '#10b981' : '#f43f5e',
                          fontSize:'0.8rem',fontWeight:500,
                        }}>
                          {isCorrect ? <FaCheck style={{fontSize:'0.6rem'}}/> : <FaTimesCircle style={{fontSize:'0.6rem'}}/>}
                          {s.selected_answer || 'N/A'}
                        </span>
                      </td>
                      {!isCorrect && (
                        <td style={{color:'#34d399',fontSize:'0.8rem',fontWeight:500}}>
                          {s.correct_answer || 'Unknown'}
                        </td>
                      )}
                      <td style={{textAlign:'right'}}>
                        <div style={{display:'flex',alignItems:'center',justifyContent:'flex-end',gap:8}}>
                          <div style={{
                            width:60,height:4,background:'rgba(255,255,255,0.06)',
                            borderRadius:2,overflow:'hidden',flexShrink:0,
                          }}>
                            <div style={{
                              height:'100%',borderRadius:2,
                              width:`${((s.totalScore || 0)/topScore)*100}%`,
                              background: isCorrect
                                ? 'linear-gradient(90deg,#059669,#10b981)'
                                : 'linear-gradient(90deg,#be123c,#f43f5e)',
                            }}/>
                          </div>
                          <span style={{
                            fontFamily:'Outfit,sans-serif',fontWeight:700,fontSize:'0.9rem',
                            color: isCorrect ? '#10b981' : '#94a3b8',
                            minWidth:32,textAlign:'right',
                          }}>
                            {s.totalScore || 0}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span style={{
                          display:'inline-flex',alignItems:'center',justifyContent:'center',
                          padding:'0.2rem 0.6rem',borderRadius:4,
                          fontFamily:'Outfit,sans-serif',fontWeight:700,fontSize:'0.8rem',
                          background: isCorrect ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.1)',
                          color:       isCorrect ? '#10b981' : '#f43f5e',
                          border:`1px solid ${isCorrect ? 'rgba(16,185,129,0.25)' : 'rgba(244,63,94,0.2)'}`,
                        }}>
                          {isCorrect ? `+${s.points_earned || 10} pts` : '0 pts'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{
                padding:'0.875rem 1rem',
                borderTop:'1px solid rgba(255,255,255,0.06)',
                display:'flex',alignItems:'center',gap:'1.5rem',
                background:'rgba(255,255,255,0.01)',
              }}>
                {isCorrect ? (
                  <>
                    <div style={{display:'flex',flexDirection:'column',gap:2}}>
                      <span style={{fontSize:'0.62rem',color:'#475569',textTransform:'uppercase',letterSpacing:'0.08em',fontWeight:600}}>Students Correct</span>
                      <span style={{fontFamily:'Outfit,sans-serif',fontWeight:700,color:'#10b981',fontSize:'1.05rem'}}>{sorted.length}</span>
                    </div>
                    <div style={{display:'flex',flexDirection:'column',gap:2}}>
                      <span style={{fontSize:'0.62rem',color:'#475569',textTransform:'uppercase',letterSpacing:'0.08em',fontWeight:600}}>Points Awarded</span>
                      <span style={{fontFamily:'Outfit,sans-serif',fontWeight:700,color:'#10b981',fontSize:'1.05rem'}}>{sorted.reduce((sum, s) => sum + (s.points_earned || 10), 0)} pts total</span>
                    </div>
                    <div style={{display:'flex',flexDirection:'column',gap:2}}>
                      <span style={{fontSize:'0.62rem',color:'#475569',textTransform:'uppercase',letterSpacing:'0.08em',fontWeight:600}}>Top Scorer</span>
                      <span style={{fontFamily:'Outfit,sans-serif',fontWeight:700,color:'#f1f5f9',fontSize:'0.9rem'}}>{sorted[0]?.name || 'N/A'} · {sorted[0]?.totalScore || 0} pts</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{display:'flex',flexDirection:'column',gap:2}}>
                      <span style={{fontSize:'0.62rem',color:'#475569',textTransform:'uppercase',letterSpacing:'0.08em',fontWeight:600}}>Students Wrong</span>
                      <span style={{fontFamily:'Outfit,sans-serif',fontWeight:700,color:'#f43f5e',fontSize:'1.05rem'}}>{sorted.length}</span>
                    </div>
                    <div style={{display:'flex',flexDirection:'column',gap:2}}>
                      <span style={{fontSize:'0.62rem',color:'#475569',textTransform:'uppercase',letterSpacing:'0.08em',fontWeight:600}}>Points Missed</span>
                      <span style={{fontFamily:'Outfit,sans-serif',fontWeight:700,color:'#f43f5e',fontSize:'1.05rem'}}>{sorted.length * 10} pts missed</span>
                    </div>
                    <div style={{display:'flex',flexDirection:'column',gap:2}}>
                      <span style={{fontSize:'0.62rem',color:'#475569',textTransform:'uppercase',letterSpacing:'0.08em',fontWeight:600}}>Correct Answer</span>
                      <span style={{fontFamily:'IBM Plex Sans,sans-serif',fontWeight:500,color:'#34d399',fontSize:'0.82rem'}}>{sorted[0]?.correct_answer || 'Unknown'}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  /* ══════════════════════════════════════════
     STUDENT ANSWER MODAL
  ══════════════════════════════════════════ */
  const renderModal = () => {
    if (!modal) return null;
    const { student, type, questions } = modal;
    const ok = type === 'correct';
    return (
      <div className={styles.modalOverlay} onClick={closeModal}>
        <div className={styles.modalBox} onClick={e=>e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div>
              <h2 className={styles.modalTitle}>{ok ? '✅ Correct Answers' : '❌ Wrong Answers'}</h2>
              <p className={styles.modalSubtitle}>
                {student.name} — {questions.length} {ok?'correct':'wrong'} out of {student.attempted || 0} attempted
              </p>
            </div>
            <button className={styles.modalClose} onClick={closeModal}><FaTimes/></button>
          </div>
          {questions.length === 0
            ? <div className={styles.modalEmpty}>No {ok?'correct':'wrong'} answers recorded.</div>
            : (
              <div className={styles.modalTable}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr><th>#</th><th>Question</th><th>Difficulty</th><th>Student's Answer</th>{!ok&&<th>Correct Answer</th>}</tr>
                  </thead>
                  <tbody>
                    {questions.map((q,i) => (
                      <tr key={q.question_id || i}>
                        <td style={{color:'#2d3a4a',fontWeight:700,fontFamily:'Outfit'}}>{i+1}</td>
                        <td>{q.question_text || 'Unknown'}</td>
                        <td><span className={`${styles.difficultyBadge} ${styles[q.difficulty?.toLowerCase()] || ''}`}>{q.difficulty || 'Medium'}</span></td>
                        <td>
                          <span className={ok ? styles.correctAnswer : styles.wrongAnswer}>
                            {ok ? <FaCheck/> : <FaTimesCircle/>}{' '}{q.selected_answer || 'N/A'}
                          </span>
                        </td>
                        {!ok && <td className={styles.correctAnswerCell}>{q.correct_answer || 'Unknown'}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </div>
      </div>
    );
  };

  /* ══════════════════════════════════════════
     QUICK STAT MODAL
  ══════════════════════════════════════════ */
  const renderStatModal = () => {
    if (!statModal) return null;
    const { type } = statModal;
    const cfg = {
      hardest:  { title:'🔥 Hardest Questions',     subtitle:'All questions sorted by lowest success rate' },
      easiest:  { title:'🌿 Easiest Questions',      subtitle:'All questions sorted by highest success rate' },
      active:   { title:'⚡ Most Active Students',   subtitle:'Students ranked by games played' },
      improved: { title:'🏆 Most Improved Students', subtitle:'Students ranked by improvement points' },
    }[type];
    
    const qa = analyticsData.questionAnalytics;
    const sp = analyticsData.studentPerformance;
    const it = analyticsData.improvementTrends;

    const isQ = type === 'hardest' || type === 'easiest';
    let rows = [];
    if (type === 'hardest')  rows = [...qa].sort((a,b)=> (a.successRate || 0) - (b.successRate || 0));
    if (type === 'easiest')  rows = [...qa].sort((a,b)=> (b.successRate || 0) - (a.successRate || 0));
    if (type === 'active')   rows = [...sp].sort((a,b)=> (b.gamesPlayed || 0) - (a.gamesPlayed || 0));
    if (type === 'improved') rows = [...it].sort((a,b)=> (b.improvement || 0) - (a.improvement || 0));
    const topImp = type === 'improved' ? (rows[0]?.improvement || 1) : 1;

    return (
      <div className={styles.modalOverlay} onClick={closeStatModal}>
        <div className={styles.modalBox} style={{maxWidth:960}} onClick={e=>e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div>
              <h2 className={styles.modalTitle}>{cfg.title}</h2>
              <p className={styles.modalSubtitle}>{cfg.subtitle}</p>
            </div>
            <button className={styles.modalClose} onClick={closeStatModal}><FaTimes/></button>
          </div>
          <div className={styles.modalTable}>
            {isQ ? (
              <table className={styles.dataTable}>
                <thead><tr><th>Rank</th><th>Question</th><th>Difficulty</th><th>Attempted</th><th>Correct</th><th>Wrong</th><th>Success Rate</th><th>Avg Time</th></tr></thead>
                <tbody>
                  {rows.map((q,i) => {
                    const rc = q.successRate >= 85 ? '#10b981' : q.successRate >= 60 ? '#f59e0b' : '#f43f5e';
                    return (
                      <tr key={q.id || i}>
                        <td>
                          <span className={styles.rankBadge} style={{
                            background: i===0?(type==='hardest'?'rgba(244,63,94,0.1)':'rgba(16,185,129,0.1)'):'transparent',
                            color:      i===0?(type==='hardest'?'#f43f5e':'#10b981'):'#2d3a4a'
                          }}>#{i+1}</span>
                        </td>
                        <td style={{maxWidth:260}}>{q.text || 'Unknown'}</td>
                        <td><span className={`${styles.difficultyBadge} ${styles[q.difficulty?.toLowerCase()] || ''}`}>{q.difficulty || 'Medium'}</span></td>
                        <td>{q.totalAttempts || 0}</td>
                        <td className={styles['text-green-400']}>{q.correctCount || 0}</td>
                        <td className={styles['text-red-400']}>{q.wrongCount || 0}</td>
                        <td>
                          <div style={{display:'flex',alignItems:'center',gap:8}}>
                            <div className={styles.statRateBar}><div className={styles.statRateFill} style={{width:`${q.successRate || 0}%`,background:rc}}/></div>
                            <span style={{color:rc,fontWeight:700,fontSize:'0.78rem',fontFamily:'Outfit',minWidth:36}}>{(q.successRate || 0).toFixed(1)}%</span>
                          </div>
                        </td>
                        <td style={{color:'#38bdf8'}}>{(q.avgTime || 0).toFixed(1)}s</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : type === 'active' ? (
              <table className={styles.dataTable}>
                <thead><tr><th>Rank</th><th>Student</th><th>Email</th><th>Games</th><th>Score</th><th>Accuracy</th></tr></thead>
                <tbody>
                  {rows.map((s,i) => (
                    <tr key={s.id || i}>
                      <td><span className={styles.rankBadge} style={{background:i<3?'rgba(245,158,11,0.1)':'transparent',color:i<3?'#f59e0b':'#2d3a4a'}}>{i<3?['🥇','🥈','🥉'][i]:`#${i+1}`}</span></td>
                      <td className={styles['font-semibold']}>{s.name || 'Unknown'}</td>
                      <td className={styles['text-gray-400']}>{s.email || 'N/A'}</td>
                      <td><span style={{color:'#f59e0b',fontWeight:700,fontFamily:'Outfit'}}>{s.gamesPlayed || 0}</span> <span style={{color:'#2d3a4a',fontSize:'0.75rem'}}>games</span></td>
                      <td style={{color:'#a78bfa',fontWeight:700,fontFamily:'Outfit'}}>{s.totalScore || 0}</td>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:8}}>
                          <div className={styles.statRateBar}><div className={styles.statRateFill} style={{width:`${s.accuracy || 0}%`,background:'#10b981'}}/></div>
                          <span style={{color:'#10b981',fontWeight:700,fontSize:'0.78rem',fontFamily:'Outfit'}}>{(s.accuracy || 0).toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className={styles.dataTable}>
                <thead><tr><th>Rank</th><th>Student</th><th>Points Gained</th><th>Relative Progress</th></tr></thead>
                <tbody>
                  {rows.map((s,i) => (
                    <tr key={s.name || i}>
                      <td><span className={styles.rankBadge} style={{background:i<3?'rgba(139,92,246,0.1)':'transparent',color:i<3?'#8b5cf6':'#2d3a4a'}}>{i<3?['🥇','🥈','🥉'][i]:`#${i+1}`}</span></td>
                      <td className={styles['font-semibold']}>{s.name || 'Unknown'}</td>
                      <td><span style={{color:'#8b5cf6',fontWeight:700,fontFamily:'Outfit',fontSize:'1rem'}}>+{s.improvement || 0}</span><span style={{color:'#2d3a4a',marginLeft:4,fontSize:'0.75rem'}}>pts</span></td>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:8}}>
                          <div className={styles.statRateBar}><div className={styles.statRateFill} style={{width:`${((s.improvement || 0)/topImp)*100}%`,background:'linear-gradient(90deg,#7c3aed,#8b5cf6)'}}/></div>
                          <span style={{color:'#475569',fontSize:'0.75rem',fontFamily:'Outfit'}}>{(((s.improvement || 0)/topImp)*100).toFixed(0)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    );
  };

  /* ══════════════════════════════════════════
     LOADING
  ══════════════════════════════════════════ */
  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.loadingInner}>
          <div className={styles.loadingSpinner}/>
          <p className={styles.loadingText}>Loading analytics from database...</p>
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════ */
  return (
    <div className={styles.dashboard}>

      {/* ── Navigation Bar ── */}
      <header className={styles.header}>
        <div className={styles.title}>
          <div className={styles.titleIcon}><FaChartLine/></div>
          Teacher Analytics
          <div className={styles.titleDot}/>
        </div>
        <div className={styles.controls}>
          <div className={styles.filterGroup}>
            <FaFilter/>
            <select value={timeRange} onChange={e=>setTimeRange(e.target.value)} className={styles.select}>
              <option value="day">Last 24 hrs</option>
              <option value="week">Last Week</option>
              <option value="month">Last Month</option>
              <option value="year">Last Year</option>
              <option value="all">All Time</option>
            </select>
          </div>
          <div className={styles.filterGroup}>
            <select value={selectedGame} onChange={e=>setSelectedGame(e.target.value)} className={styles.select}>
              <option value="all">All Games</option>
              <option value="wisdom-warfare">Wisdom Warfare</option>
              <option value="crossword">Crossword</option>
            </select>
          </div>
          <button onClick={exportToExcel} className={styles.exportBtn}>
            <FaDownload style={{fontSize:'0.7rem'}}/> Export
          </button>
          <button onClick={onLogout} className={styles.logoutBtn}>
            <FaSignOutAlt style={{fontSize:'0.7rem'}}/> Logout
          </button>
        </div>
      </header>

      {/* ── Page Body ── */}
      <div className={styles.pageBody}>

        {selectedGame === 'wisdom-warfare' ? (
          <div className={styles.comingSoon}>
            <h2>⚔️ Wisdom Warfare Analytics</h2>
            <p>Detailed game-specific analytics coming soon...</p>
          </div>
        ) : selectedGame === 'crossword' ? (
          <div className={styles.comingSoon}>
            <h2>🧩 Crossword Analytics</h2>
            <p>Detailed game-specific analytics coming soon...</p>
          </div>
        ) : (
          <>
            {/* Overview */}
            <p className={styles.sectionLabel}>Overview</p>
            {renderOverviewCards()}

            {/* Charts row 1 */}
            <p className={styles.sectionLabel} style={{marginTop:'1.5rem'}}>Performance</p>
            <div className={styles.chartsGrid}>
              {analyticsData.studentPerformance.length > 0 ? renderPerformanceChart() : (
                <div className={styles.chartCard}>
                  <h3 className={styles.chartTitle}>No student data available</h3>
                </div>
              )}
              {analyticsData.questionAnalytics.length > 0 ? renderPieChart() : (
                <div className={styles.chartCard}>
                  <h3 className={styles.chartTitle}>No question data available</h3>
                </div>
              )}
            </div>

            {/* Charts row 2 */}
            <div className={styles.chartsGrid}>
              {analyticsData.difficultyBreakdown.length > 0 ? renderDifficultyChart() : (
                <div className={styles.chartCard}>
                  <h3 className={styles.chartTitle}>No difficulty data available</h3>
                </div>
              )}
              {analyticsData.dailyActivity.length > 0 ? renderActivityChart() : (
                <div className={styles.chartCard}>
                  <h3 className={styles.chartTitle}>No activity data available</h3>
                </div>
              )}
            </div>

            {/* Charts row 3 + Quick Stats */}
            <div className={styles.chartsGrid}>
              {analyticsData.studentPerformance.length > 0 ? renderRadarChart() : (
                <div className={styles.chartCard}>
                  <h3 className={styles.chartTitle}>No radar data available</h3>
                </div>
              )}
              {renderQuickStats()}
            </div>

            {/* Tables */}
            <p className={styles.sectionLabel} style={{marginTop:'1.5rem'}}>Detailed Records</p>
            {analyticsData.studentPerformance.length > 0 ? renderStudentTable() : (
              <div className={styles.tableCard}>
                <h3 className={styles.chartTitle}>No student records found</h3>
              </div>
            )}
            {analyticsData.questionAnalytics.length > 0 ? renderQuestionTable() : (
              <div className={styles.tableCard}>
                <h3 className={styles.chartTitle}>No question records found</h3>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      {renderModal()}
      {renderStatModal()}
      {renderQModal()}
      {renderPieModal()}
    </div>
  );
};

export default TeacherAnalyticsDashboard;