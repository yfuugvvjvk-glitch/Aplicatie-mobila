/**
 * Editor specializat pentru subtask-urile cu câmpuri speciale
 * Se afișează în locul editorului generic când subtask-ul are un kind special
 */
import React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SUBTASK_KINDS, FINANCIAL_TYPES } from '../utils/categoryDefinitions';
import {
  getCourseDurationMinutes,
  getCourseTotalCost,
  getCoursesDurationMinutes,
  getCoursesTotalCost,
  normalizeVices,
  normalizeRecycleProgress,
} from '../utils/subTaskPlans';
import { generateId } from '../utils/uuid';

// ─── Câmp dată (web: date picker, mobil: text) ────────────────────────────────
function DateField({ value, onChange, placeholder, style }) {
  if (Platform.OS === 'web') {
    return (
      <input
        type="date"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        style={{ border: '1px solid #D0D8F0', borderRadius: 10, padding: 10, fontSize: 14, ...(style || {}) }}
      />
    );
  }
  return (
    <TextInput
      style={[s.input, style]}
      value={value || ''}
      onChangeText={onChange}
      placeholder={placeholder}
      autoCapitalize="none"
    />
  );
}

function formatCourseDuration(minutes) {
  if (!(minutes > 0)) return '0h';
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes - days * 24 * 60) / 60);
  const mins = Math.round(minutes - days * 24 * 60 - hours * 60);
  return [days ? `${days}z` : '', hours ? `${hours}h` : '', mins && !days ? `${mins}m` : '']
    .filter(Boolean)
    .join(' ') || '0h';
}

// ─── Câmp sumă + tip financiar ────────────────────────────────────────────────
function FinancialItemRow({ item, index, onChange, onRemove, budgetKind }) {
  const types = budgetKind === 'income' ? FINANCIAL_TYPES.income : FINANCIAL_TYPES.expense;
  return (
    <View style={s.financialRow}>
      <View style={s.financialAmountRow}>
        <TextInput
          style={[s.input, s.amountInput]}
          value={String(item.amount || '')}
          onChangeText={(v) => /^\d*\.?\d*$/.test(v) && onChange(index, 'amount', v)}
          keyboardType="decimal-pad"
          placeholder="Sumă (lei)"
          accessibilityLabel={`Sumă ${index + 1}`}
        />
        <TouchableOpacity style={s.removeBtn} onPress={() => onRemove(index)}>
          <Text style={s.removeBtnText}>✕</Text>
        </TouchableOpacity>
      </View>
      <TextInput
        style={s.input}
        value={item.label || ''}
        onChangeText={(v) => onChange(index, 'label', v)}
        placeholder={budgetKind === 'income' ? 'Ce reprezintă? (ex: Salariu)' : 'Ce reprezintă? (ex: Factură curent)'}
        accessibilityLabel={`Descriere sumă ${index + 1}`}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={s.typeRow}>
          {types.map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[s.typeChip, item.type === t.key && s.typeChipActive]}
              onPress={() => onChange(index, 'type', t.key)}
            >
              <Text style={[s.typeChipText, item.type === t.key && s.typeChipTextActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Editor Buget (Income / Expense) ─────────────────────────────────────────
function BudgetEditor({ kind, domainDetails, onChange }) {
  const budgetKind = kind === SUBTASK_KINDS.INCOME ? 'income' : 'expense';
  const items = domainDetails.financialItems || [{ id: generateId(), amount: '', label: '', type: '' }];

  const updateItem = (index, field, value) => {
    const updated = items.map((item, i) => i === index ? { ...item, [field]: value } : item);
    onChange({ ...domainDetails, financialItems: updated, budgetKind });
  };

  const addItem = () => {
    onChange({
      ...domainDetails,
      financialItems: [...items, { id: generateId(), amount: '', label: '', type: '' }],
      budgetKind,
    });
  };

  const removeItem = (index) => {
    if (items.length === 1) return;
    onChange({
      ...domainDetails,
      financialItems: items.filter((_, i) => i !== index),
      budgetKind,
    });
  };

  const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>
        {budgetKind === 'income' ? '💰 Intrări venituri' : '💸 Intrări cheltuieli'}
      </Text>
      <Text style={s.hint}>
        Adaugă câte o înregistrare pentru fiecare sumă. Ele se adună automat.
      </Text>
      {items.map((item, index) => (
        <FinancialItemRow
          key={item.id || index}
          item={item}
          index={index}
          onChange={updateItem}
          onRemove={removeItem}
          budgetKind={budgetKind}
        />
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addItem}>
        <Text style={s.addItemBtnText}>+ Adaugă {budgetKind === 'income' ? 'venit' : 'cheltuială'}</Text>
      </TouchableOpacity>
      {total > 0 && (
        <View style={[s.totalBox, { borderColor: budgetKind === 'income' ? '#27AE60' : '#E74C3C' }]}>
          <Text style={[s.totalLabel, { color: budgetKind === 'income' ? '#27AE60' : '#E74C3C' }]}>
            Total {budgetKind === 'income' ? 'venituri' : 'cheltuieli'}: {total.toFixed(2)} lei
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Editor Locuință — Factură ────────────────────────────────────────────────
function BillEditor({ domainDetails, onChange }) {
  const bills = domainDetails.bills || [{ id: generateId(), name: '', amount: '', budgetKind: 'expense', type: 'bill' }];

  const updateBill = (index, field, value) => {
    const updated = bills.map((b, i) => i === index ? { ...b, [field]: value } : b);
    onChange({ ...domainDetails, bills: updated });
  };

  const addBill = () => {
    onChange({
      ...domainDetails,
      bills: [...bills, { id: generateId(), name: '', amount: '', budgetKind: 'expense', type: 'bill' }],
    });
  };

  const removeBill = (index) => {
    if (bills.length === 1) return;
    onChange({ ...domainDetails, bills: bills.filter((_, i) => i !== index) });
  };

  const totalIncome = bills.filter((b) => b.budgetKind === 'income').reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const totalExpense = bills.filter((b) => b.budgetKind === 'expense').reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const balance = totalIncome - totalExpense;

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>📄 Facturi</Text>
      {bills.map((bill, index) => (
        <View key={bill.id || index} style={s.billRow}>
          <View style={s.financialAmountRow}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={bill.name}
              onChangeText={(v) => updateBill(index, 'name', v)}
              placeholder="Nume factură"
            />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeBill(index)}>
              <Text style={s.removeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={s.input}
            value={String(bill.amount || '')}
            onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateBill(index, 'amount', v)}
            keyboardType="decimal-pad"
            placeholder="Sumă (lei)"
          />
          <View style={s.typeRow}>
            {[
              { key: 'expense', label: '💸 Cheltuială' },
              { key: 'income', label: '💰 Venit' },
            ].map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[s.typeChip, bill.budgetKind === opt.key && s.typeChipActive]}
                onPress={() => updateBill(index, 'budgetKind', opt.key)}
              >
                <Text style={[s.typeChipText, bill.budgetKind === opt.key && s.typeChipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addBill}>
        <Text style={s.addItemBtnText}>+ Adaugă factură</Text>
      </TouchableOpacity>
      {(totalIncome > 0 || totalExpense > 0) && (
        <View style={s.balanceBox}>
          {totalIncome > 0 && <Text style={s.balanceIncome}>+ {totalIncome.toFixed(2)} lei venituri</Text>}
          {totalExpense > 0 && <Text style={s.balanceExpense}>- {totalExpense.toFixed(2)} lei cheltuieli</Text>}
          <Text style={[s.balanceTotal, { color: balance >= 0 ? '#27AE60' : '#E74C3C' }]}>
            Balanță: {balance >= 0 ? '+' : ''}{balance.toFixed(2)} lei
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Editor Mașini — Asigurare ────────────────────────────────────────────────
function CarInsuranceEditor({ domainDetails, onChange }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🛡️ Asigurare</Text>
      <Text style={s.label}>Nume asigurare</Text>
      <TextInput style={s.input} value={domainDetails.insuranceName || ''} onChangeText={(v) => onChange({ ...domainDetails, insuranceName: v })} placeholder="ex: RCA, CASCO" />
      <Text style={s.label}>Descriere</Text>
      <TextInput style={[s.input, s.textArea]} value={domainDetails.description || ''} onChangeText={(v) => onChange({ ...domainDetails, description: v })} placeholder="Detalii asigurare" multiline />
      <Text style={s.label}>Preț (lei)</Text>
      <TextInput style={s.input} value={String(domainDetails.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && onChange({ ...domainDetails, price: v })} keyboardType="decimal-pad" placeholder="ex: 1200.00" />
      <Text style={s.label}>Tip</Text>
      <View style={s.typeRow}>
        {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit' }].map((opt) => (
          <TouchableOpacity key={opt.key} style={[s.typeChip, domainDetails.budgetKind === opt.key && s.typeChipActive]} onPress={() => onChange({ ...domainDetails, budgetKind: opt.key })}>
            <Text style={[s.typeChipText, domainDetails.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={s.hint}>⏰ Reminder automat cu 2 săptămâni înainte de expirare</Text>
    </View>
  );
}

// ─── Editor Mașini — Revizie ──────────────────────────────────────────────────
function CarServiceEditor({ domainDetails, onChange }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🔧 Revizie</Text>
      <Text style={s.label}>Nume</Text>
      <TextInput style={s.input} value={domainDetails.serviceName || ''} onChangeText={(v) => onChange({ ...domainDetails, serviceName: v })} placeholder="ex: Revizie anuală" />
      <Text style={s.label}>Descriere</Text>
      <TextInput style={[s.input, s.textArea]} value={domainDetails.description || ''} onChangeText={(v) => onChange({ ...domainDetails, description: v })} multiline placeholder="Ce include revizia" />
      <Text style={s.label}>Preț (lei)</Text>
      <TextInput style={s.input} value={String(domainDetails.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && onChange({ ...domainDetails, price: v })} keyboardType="decimal-pad" placeholder="ex: 500.00" />
      <View style={s.typeRow}>
        {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit' }].map((opt) => (
          <TouchableOpacity key={opt.key} style={[s.typeChip, domainDetails.budgetKind === opt.key && s.typeChipActive]} onPress={() => onChange({ ...domainDetails, budgetKind: opt.key })}>
            <Text style={[s.typeChipText, domainDetails.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={s.hint}>🔄 Se repetă la 2 ani. ⏰ Reminder cu 2 săptămâni înainte.</Text>
    </View>
  );
}

// ─── Editor Mașini — Cauciucuri ───────────────────────────────────────────────
function CarTiresEditor({ domainDetails, onChange }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🛞 Schimb cauciucuri</Text>
      <Text style={s.label}>Nume</Text>
      <TextInput style={s.input} value={domainDetails.tiresName || ''} onChangeText={(v) => onChange({ ...domainDetails, tiresName: v })} placeholder="ex: Cauciucuri iarnă" />
      <Text style={s.label}>Descriere</Text>
      <TextInput style={[s.input, s.textArea]} value={domainDetails.description || ''} onChangeText={(v) => onChange({ ...domainDetails, description: v })} multiline placeholder="Detalii schimb" />
      <Text style={s.label}>Preț (lei)</Text>
      <TextInput style={s.input} value={String(domainDetails.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && onChange({ ...domainDetails, price: v })} keyboardType="decimal-pad" placeholder="ex: 300.00" />
      <View style={s.typeRow}>
        {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit' }].map((opt) => (
          <TouchableOpacity key={opt.key} style={[s.typeChip, domainDetails.budgetKind === opt.key && s.typeChipActive]} onPress={() => onChange({ ...domainDetails, budgetKind: opt.key })}>
            <Text style={[s.typeChipText, domainDetails.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={s.hint}>🔄 Se repetă de 2 ori/an. ⏰ Reminder cu 2 săptămâni înainte de data selectată.</Text>
    </View>
  );
}

// ─── Editor Mașini — Combustibil ─────────────────────────────────────────────
function CarFuelEditor({ domainDetails, onChange }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>⛽ Alimentare combustibil</Text>
      <Text style={s.label}>Stație / Locație</Text>
      <TextInput style={s.input} value={domainDetails.fuelName || ''} onChangeText={(v) => onChange({ ...domainDetails, fuelName: v })} placeholder="ex: OMV, Rompetrol" />
      <Text style={s.label}>Descriere</Text>
      <TextInput style={[s.input, s.textArea]} value={domainDetails.description || ''} onChangeText={(v) => onChange({ ...domainDetails, description: v })} multiline placeholder="ex: benzină, motorină" />
      <Text style={s.label}>Preț (lei)</Text>
      <TextInput style={s.input} value={String(domainDetails.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && onChange({ ...domainDetails, price: v })} keyboardType="decimal-pad" placeholder="ex: 250.00" />
      <View style={s.typeRow}>
        {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit' }].map((opt) => (
          <TouchableOpacity key={opt.key} style={[s.typeChip, domainDetails.budgetKind === opt.key && s.typeChipActive]} onPress={() => onChange({ ...domainDetails, budgetKind: opt.key })}>
            <Text style={[s.typeChipText, domainDetails.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ─── Editor Vacanță ───────────────────────────────────────────────────────────
function VacationEditor({ domainDetails, onChange }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>✈️ Planificare concediu</Text>
      <Text style={s.label}>Buget alocat (lei)</Text>
      <TextInput
        style={s.input}
        value={String(domainDetails.allocatedBudget || '')}
        onChangeText={(v) => /^\d*\.?\d*$/.test(v) && onChange({ ...domainDetails, allocatedBudget: v })}
        keyboardType="decimal-pad"
        placeholder="ex: 2000.00"
      />
      <Text style={s.hint}>
        Hotelurile/cazările se adaugă în secțiunea „Hoteluri / cazări în această călătorie”, cu căutare automată după destinație, perioadă și bugetul alocat.
      </Text>
    </View>
  );
}

// ─── Editor Muncă ─────────────────────────────────────────────────────────────
function WorkActivityEditor({ domainDetails, onChange }) {
  const items = domainDetails.financialItems || [];
  const totalIncome = items.filter((i) => i.budgetKind === 'income').reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalExpense = items.filter((i) => i.budgetKind === 'expense').reduce((s, i) => s + (Number(i.amount) || 0), 0);

  const addItem = (budgetKind) => {
    onChange({ ...domainDetails, financialItems: [...items, { id: generateId(), label: '', amount: '', budgetKind, type: budgetKind === 'income' ? 'other_income' : 'other_expense' }] });
  };
  const updateItem = (index, field, value) => {
    const updated = items.map((item, i) => i === index ? { ...item, [field]: value } : item);
    onChange({ ...domainDetails, financialItems: updated });
  };
  const removeItem = (index) => onChange({ ...domainDetails, financialItems: items.filter((_, i) => i !== index) });

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>💼 Cheltuieli / Venituri activitate</Text>
      {items.map((item, index) => (
        <View key={item.id || index} style={[s.billRow, { borderLeftColor: item.budgetKind === 'income' ? '#27AE60' : '#E74C3C' }]}>
          <View style={s.financialAmountRow}>
            <Text style={{ fontSize: 12, color: item.budgetKind === 'income' ? '#27AE60' : '#E74C3C', fontWeight: '700', marginRight: 8 }}>
              {item.budgetKind === 'income' ? '💰' : '💸'}
            </Text>
            <TextInput style={[s.input, { flex: 1 }]} value={item.label} onChangeText={(v) => updateItem(index, 'label', v)} placeholder="Descriere (ex: Masă, Deplasare)" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeItem(index)}>
              <Text style={s.removeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          <TextInput style={s.input} value={String(item.amount || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateItem(index, 'amount', v)} keyboardType="decimal-pad" placeholder="Sumă (lei)" />
        </View>
      ))}
      <View style={s.addItemsRow}>
        <TouchableOpacity style={[s.addItemBtn, { flex: 1, backgroundColor: '#E8F8EF', borderColor: '#27AE60' }]} onPress={() => addItem('income')}>
          <Text style={[s.addItemBtnText, { color: '#27AE60' }]}>+ Venit</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.addItemBtn, { flex: 1, backgroundColor: '#FDECEA', borderColor: '#E74C3C', marginLeft: 8 }]} onPress={() => addItem('expense')}>
          <Text style={[s.addItemBtnText, { color: '#E74C3C' }]}>+ Cheltuială</Text>
        </TouchableOpacity>
      </View>
      {(totalIncome > 0 || totalExpense > 0) && (
        <View style={s.balanceBox}>
          {totalIncome > 0 && <Text style={s.balanceIncome}>+ {totalIncome.toFixed(2)} lei venituri</Text>}
          {totalExpense > 0 && <Text style={s.balanceExpense}>- {totalExpense.toFixed(2)} lei cheltuieli</Text>}
          <Text style={[s.balanceTotal, { color: totalIncome - totalExpense >= 0 ? '#27AE60' : '#E74C3C' }]}>
            Balanță: {(totalIncome - totalExpense) >= 0 ? '+' : ''}{(totalIncome - totalExpense).toFixed(2)} lei
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Editor Aniversări (Zile naștere / Sărbători) ─────────────────────────────
function CelebrationEditor({ domainDetails, onChange, kind }) {
  const title = kind === SUBTASK_KINDS.BIRTHDAY ? '🎂 Zi de naștere' : '🎉 Sărbătoare';
  const gifts = domainDetails.gifts || [{ id: generateId(), name: '', price: '', budgetKind: 'expense' }];
  const totalExpense = gifts.filter((g) => g.budgetKind === 'expense').reduce((s, g) => s + (Number(g.price) || 0), 0);
  const totalIncome = gifts.filter((g) => g.budgetKind === 'income').reduce((s, g) => s + (Number(g.price) || 0), 0);

  const updateGift = (index, field, value) => {
    const updated = gifts.map((g, i) => i === index ? { ...g, [field]: value } : g);
    onChange({ ...domainDetails, gifts: updated });
  };
  const addGift = () => onChange({ ...domainDetails, gifts: [...gifts, { id: generateId(), name: '', price: '', budgetKind: 'expense' }] });
  const removeGift = (index) => { if (gifts.length === 1) return; onChange({ ...domainDetails, gifts: gifts.filter((_, i) => i !== index) }); };

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      <Text style={s.label}>Cadouri / Cheltuieli</Text>
      {gifts.map((gift, index) => (
        <View key={gift.id || index} style={s.billRow}>
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1 }]} value={gift.name} onChangeText={(v) => updateGift(index, 'name', v)} placeholder="Nume cadou / cheltuială" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeGift(index)}>
              <Text style={s.removeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          <TextInput style={s.input} value={String(gift.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateGift(index, 'price', v)} keyboardType="decimal-pad" placeholder="Preț (lei)" />
          <View style={s.typeRow}>
            {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit' }].map((opt) => (
              <TouchableOpacity key={opt.key} style={[s.typeChip, gift.budgetKind === opt.key && s.typeChipActive]} onPress={() => updateGift(index, 'budgetKind', opt.key)}>
                <Text style={[s.typeChipText, gift.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addGift}>
        <Text style={s.addItemBtnText}>+ Adaugă cadou/cheltuială</Text>
      </TouchableOpacity>
      {(totalExpense > 0 || totalIncome > 0) && (
        <View style={s.balanceBox}>
          {totalExpense > 0 && <Text style={s.balanceExpense}>- {totalExpense.toFixed(2)} lei cheltuieli</Text>}
          {totalIncome > 0 && <Text style={s.balanceIncome}>+ {totalIncome.toFixed(2)} lei venituri</Text>}
        </View>
      )}
      <Text style={s.hint}>⏰ Reminder automat cu 7 zile înainte</Text>
    </View>
  );
}

// ─── Editor Sală de sport ─────────────────────────────────────────────────────
function GymEditor({ domainDetails, onChange }) {
  const exercises = domainDetails.exercises || [{ id: generateId(), name: '', sets: '', reps: '', pauseSec: '', secPerSet: '' }];

  const calcExerciseTime = (ex) => {
    const sets = Number(ex.sets) || 0;
    const secPerSet = Number(ex.secPerSet) || 0;
    const pauseSec = Number(ex.pauseSec) || 0;
    if (!sets || !secPerSet) return null;
    return sets * secPerSet + Math.max(0, sets - 1) * pauseSec;
  };

  const totalSec = exercises.reduce((sum, ex) => sum + (calcExerciseTime(ex) || 0), 0);
  const allocatedMin = Number(domainDetails.allocatedMinutes) || 0;
  const overTime = allocatedMin > 0 && totalSec > allocatedMin * 60;

  const updateEx = (index, field, value) => {
    const updated = exercises.map((ex, i) => i === index ? { ...ex, [field]: value } : ex);
    onChange({ ...domainDetails, exercises: updated });
  };
  const addEx = () => onChange({ ...domainDetails, exercises: [...exercises, { id: generateId(), name: '', sets: '', reps: '', pauseSec: '', secPerSet: '' }] });
  const removeEx = (index) => { if (exercises.length === 1) return; onChange({ ...domainDetails, exercises: exercises.filter((_, i) => i !== index) }); };

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🏋️ Sală de sport</Text>
      <Text style={s.label}>Locație</Text>
      <TextInput style={s.input} value={domainDetails.location || ''} onChangeText={(v) => onChange({ ...domainDetails, location: v })} placeholder="Sala de sport / locație" />
      <Text style={s.label}>Timp alocat (minute)</Text>
      <TextInput style={s.input} value={String(domainDetails.allocatedMinutes || '')} onChangeText={(v) => /^\d*$/.test(v) && onChange({ ...domainDetails, allocatedMinutes: v })} keyboardType="number-pad" placeholder="ex: 60" />
      <Text style={s.label}>Exerciții</Text>
      {exercises.map((ex, index) => (
        <View key={ex.id || index} style={[s.billRow, { borderLeftColor: '#27AE60' }]}>
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={ex.name} onChangeText={(v) => updateEx(index, 'name', v)} placeholder="Nume exercițiu (ex: Flotări)" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeEx(index)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
          </View>
          <View style={[s.financialAmountRow, { flexWrap: 'wrap' }]}>
            <TextInput style={[s.input, { flex: 1, minWidth: 80 }]} value={String(ex.reps || '')} onChangeText={(v) => /^\d*$/.test(v) && updateEx(index, 'reps', v)} keyboardType="number-pad" placeholder="Rep/serie" />
            <TextInput style={[s.input, { flex: 1, minWidth: 80, marginLeft: 6 }]} value={String(ex.sets || '')} onChangeText={(v) => /^\d*$/.test(v) && updateEx(index, 'sets', v)} keyboardType="number-pad" placeholder="Nr serii" />
            <TextInput style={[s.input, { flex: 1, minWidth: 80, marginLeft: 6 }]} value={String(ex.secPerSet || '')} onChangeText={(v) => /^\d*$/.test(v) && updateEx(index, 'secPerSet', v)} keyboardType="number-pad" placeholder="Sec/serie" />
            <TextInput style={[s.input, { flex: 1, minWidth: 80, marginLeft: 6 }]} value={String(ex.pauseSec || '')} onChangeText={(v) => /^\d*$/.test(v) && updateEx(index, 'pauseSec', v)} keyboardType="number-pad" placeholder="Pauză (sec)" />
          </View>
          {calcExerciseTime(ex) !== null && (
            <Text style={s.hint}>⏱️ Timp exercițiu: {calcExerciseTime(ex)}s ({(calcExerciseTime(ex) / 60).toFixed(1)} min) | Formula: {ex.sets}serii × {ex.secPerSet}s + {Math.max(0, Number(ex.sets) - 1)} pauze × {ex.pauseSec}s</Text>
          )}
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addEx}><Text style={s.addItemBtnText}>+ Adaugă exercițiu</Text></TouchableOpacity>
      {totalSec > 0 && (
        <View style={[s.totalBox, { borderColor: overTime ? '#E74C3C' : '#27AE60' }]}>
          <Text style={[s.totalLabel, { color: overTime ? '#E74C3C' : '#27AE60' }]}>
            Timp total: {Math.floor(totalSec / 60)}min {totalSec % 60}s
            {overTime ? ` ⚠️ Depășești cu ${Math.round((totalSec - allocatedMin * 60) / 60)} min!` : ''}
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Editor Medicamente ───────────────────────────────────────────────────────
function MedicationEditor({ domainDetails, onChange }) {
  const meds = domainDetails.medications || [{ id: generateId(), name: '', quantity: '', description: '', type: 'pastila', frequency: 'zilnic', times: ['08:00'], price: '', budgetKind: 'expense' }];

  const updateMed = (index, field, value) => {
    const updated = meds.map((m, i) => i === index ? { ...m, [field]: value } : m);
    onChange({ ...domainDetails, medications: updated });
  };
  const updateMedTime = (medIndex, timeIndex, value) => {
    const updated = meds.map((m, i) => {
      if (i !== medIndex) return m;
      const times = [...(m.times || [])];
      times[timeIndex] = value;
      return { ...m, times };
    });
    onChange({ ...domainDetails, medications: updated });
  };
  const addTime = (medIndex) => {
    const updated = meds.map((m, i) => i === medIndex ? { ...m, times: [...(m.times || []), '12:00'] } : m);
    onChange({ ...domainDetails, medications: updated });
  };
  const removeTime = (medIndex, timeIndex) => {
    const updated = meds.map((m, i) => i === medIndex ? { ...m, times: m.times.filter((_, ti) => ti !== timeIndex) } : m);
    onChange({ ...domainDetails, medications: updated });
  };
  const addMed = () => onChange({ ...domainDetails, medications: [...meds, { id: generateId(), name: '', quantity: '', description: '', type: 'pastila', frequency: 'zilnic', times: ['08:00'], price: '', budgetKind: 'expense' }] });
  const removeMed = (index) => { if (meds.length === 1) return; onChange({ ...domainDetails, medications: meds.filter((_, i) => i !== index) }); };

  const totalPrice = meds.reduce((sum, m) => sum + (Number(m.price) || 0), 0);

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>💊 Medicamente</Text>
      {meds.map((med, index) => (
        <View key={med.id || index} style={[s.billRow, { borderLeftColor: '#9B59B6' }]}>
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={med.name} onChangeText={(v) => updateMed(index, 'name', v)} placeholder="Nume medicament" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeMed(index)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
          </View>
          <TextInput style={s.input} value={med.description} onChangeText={(v) => updateMed(index, 'description', v)} placeholder="Descriere / indicații" />
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1 }]} value={med.quantity} onChangeText={(v) => updateMed(index, 'quantity', v)} placeholder="Cantitate (ex: 1 comp)" />
            <TextInput style={[s.input, { flex: 1, marginLeft: 8 }]} value={String(med.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateMed(index, 'price', v)} keyboardType="decimal-pad" placeholder="Preț (lei)" />
          </View>
          <Text style={s.label}>Tip</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={s.typeRow}>
              {['pastilă', 'sirop', 'injecție', 'cremă', 'picături', 'altul'].map((t) => (
                <TouchableOpacity key={t} style={[s.typeChip, med.type === t && s.typeChipActive]} onPress={() => updateMed(index, 'type', t)}>
                  <Text style={[s.typeChipText, med.type === t && s.typeChipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
          <Text style={s.label}>Frecvență</Text>
          <View style={s.typeRow}>
            {['zilnic', 'săptămânal', 'la 2 zile', 'la nevoie'].map((f) => (
              <TouchableOpacity key={f} style={[s.typeChip, med.frequency === f && s.typeChipActive]} onPress={() => updateMed(index, 'frequency', f)}>
                <Text style={[s.typeChipText, med.frequency === f && s.typeChipTextActive]}>{f}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.label}>Ore administrare (reminder cu 1h înainte)</Text>
          {(med.times || []).map((time, ti) => (
            <View key={ti} style={s.financialAmountRow}>
              {Platform.OS === 'web' ? (
                <input type="time" value={time} onChange={(e) => updateMedTime(index, ti, e.target.value)}
                  style={{ flex: 1, border: '1px solid #D0D8F0', borderRadius: 8, padding: 8, fontSize: 14 }} />
              ) : (
                <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={time} onChangeText={(v) => updateMedTime(index, ti, v)} placeholder="HH:MM" keyboardType="numeric" maxLength={5} />
              )}
              {(med.times || []).length > 1 && (
                <TouchableOpacity style={[s.removeBtn, { marginLeft: 8 }]} onPress={() => removeTime(index, ti)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
              )}
            </View>
          ))}
          <TouchableOpacity style={[s.addItemBtn, { marginTop: 4 }]} onPress={() => addTime(index)}><Text style={s.addItemBtnText}>+ Adaugă oră</Text></TouchableOpacity>
          <View style={[s.typeRow, { marginTop: 8 }]}>
            {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit' }].map((opt) => (
              <TouchableOpacity key={opt.key} style={[s.typeChip, med.budgetKind === opt.key && s.typeChipActive]} onPress={() => updateMed(index, 'budgetKind', opt.key)}>
                <Text style={[s.typeChipText, med.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addMed}><Text style={s.addItemBtnText}>+ Adaugă medicament</Text></TouchableOpacity>
      {totalPrice > 0 && (
        <View style={s.balanceBox}>
          <Text style={s.balanceExpense}>Total medicamente: {totalPrice.toFixed(2)} lei</Text>
        </View>
      )}
      <Text style={s.hint}>⏰ Reminder automat cu 1 oră înainte de fiecare administrare</Text>
    </View>
  );
}

// ─── Editor Vizite medicale ───────────────────────────────────────────────────
function MedicalVisitEditor({ domainDetails, onChange }) {
  const visits = domainDetails.visits || [{ id: generateId(), name: '', description: '', price: '', budgetKind: 'expense', repeatEvery: '', reminderDays: '7' }];

  const updateVisit = (index, field, value) => {
    const updated = visits.map((v, i) => i === index ? { ...v, [field]: value } : v);
    onChange({ ...domainDetails, visits: updated });
  };
  const addVisit = () => onChange({ ...domainDetails, visits: [...visits, { id: generateId(), name: '', description: '', price: '', budgetKind: 'expense', repeatEvery: '', reminderDays: '7' }] });
  const removeVisit = (index) => { if (visits.length === 1) return; onChange({ ...domainDetails, visits: visits.filter((_, i) => i !== index) }); };
  const totalPrice = visits.reduce((sum, v) => sum + (Number(v.price) || 0), 0);

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🏥 Vizite medicale</Text>
      {visits.map((visit, index) => (
        <View key={visit.id || index} style={[s.billRow, { borderLeftColor: '#E74C3C' }]}>
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={visit.name} onChangeText={(v) => updateVisit(index, 'name', v)} placeholder="Tip vizită (ex: cardiolog)" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeVisit(index)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
          </View>
          <TextInput style={[s.input, s.textArea]} value={visit.description} onChangeText={(v) => updateVisit(index, 'description', v)} placeholder="Descriere / ce analize" multiline />
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1 }]} value={String(visit.price || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateVisit(index, 'price', v)} keyboardType="decimal-pad" placeholder="Preț (lei)" />
            <TextInput style={[s.input, { flex: 1, marginLeft: 8 }]} value={String(visit.reminderDays || '')} onChangeText={(v) => /^\d*$/.test(v) && updateVisit(index, 'reminderDays', v)} keyboardType="number-pad" placeholder="Reminder (zile înainte)" />
          </View>
          <TextInput style={s.input} value={visit.repeatEvery} onChangeText={(v) => updateVisit(index, 'repeatEvery', v)} placeholder="Repetare (ex: 6 luni, anual)" />
          <View style={s.typeRow}>
            {[{ key: 'expense', label: '💸 Cheltuială' }, { key: 'income', label: '💰 Venit (decontat)' }].map((opt) => (
              <TouchableOpacity key={opt.key} style={[s.typeChip, visit.budgetKind === opt.key && s.typeChipActive]} onPress={() => updateVisit(index, 'budgetKind', opt.key)}>
                <Text style={[s.typeChipText, visit.budgetKind === opt.key && s.typeChipTextActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addVisit}><Text style={s.addItemBtnText}>+ Adaugă vizită</Text></TouchableOpacity>
      {totalPrice > 0 && (
        <View style={s.balanceBox}><Text style={s.balanceExpense}>Total vizite: {totalPrice.toFixed(2)} lei</Text></View>
      )}
    </View>
  );
}

// ─── Editor Reciclare ─────────────────────────────────────────────────────────
function RecycleEditor({ domainDetails, onChange }) {
  const items = domainDetails.recycleItems || [{ id: generateId(), material: 'plastic', quantity: '', unit: 'bucăți' }];
  const MATERIALS = ['plastic', 'metal', 'PET', 'carton', 'hârtie', 'sticlă', 'electrocasnice', 'altul'];
  const UNITS = ['bucăți', 'kg', 'litri', 'pungi'];

  const updateItem = (index, field, value) => {
    const updated = items.map((item, i) => i === index ? { ...item, [field]: value } : item);
    onChange({ ...domainDetails, recycleItems: updated });
  };
  const addItem = () => onChange({ ...domainDetails, recycleItems: [...items, { id: generateId(), material: 'plastic', quantity: '', unit: 'bucăți' }] });
  const removeItem = (index) => { if (items.length === 1) return; onChange({ ...domainDetails, recycleItems: items.filter((_, i) => i !== index) }); };

  const summary = items.filter((i) => i.quantity).map((i) => `${i.quantity} ${i.unit} ${i.material}`).join(', ');

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>♻️ Reciclare</Text>
      {items.map((item, index) => (
        <View key={item.id || index} style={[s.billRow, { borderLeftColor: '#27AE60' }]}>
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={String(item.quantity || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateItem(index, 'quantity', v)} keyboardType="decimal-pad" placeholder="Cantitate" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeItem(index)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
          </View>
          <Text style={s.label}>Unitate</Text>
          <View style={s.typeRow}>
            {UNITS.map((u) => (
              <TouchableOpacity key={u} style={[s.typeChip, item.unit === u && s.typeChipActive]} onPress={() => updateItem(index, 'unit', u)}>
                <Text style={[s.typeChipText, item.unit === u && s.typeChipTextActive]}>{u}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.label}>Material</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={s.typeRow}>
              {MATERIALS.map((m) => (
                <TouchableOpacity key={m} style={[s.typeChip, item.material === m && s.typeChipActive]} onPress={() => updateItem(index, 'material', m)}>
                  <Text style={[s.typeChipText, item.material === m && s.typeChipTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addItem}><Text style={s.addItemBtnText}>+ Adaugă material</Text></TouchableOpacity>
      {summary && <Text style={[s.hint, { color: '#27AE60', fontWeight: '600' }]}>♻️ {summary}</Text>}
      <ProgressTrackersEditor
        icon="♻️"
        title="Progres reciclare (cantități zilnice)"
        field="recycleProgress"
        namePlaceholder="Material (ex: PET, hârtie)"
        unitPlaceholder="Unitate (kg, bucăți)"
        addLabel="+ Adaugă urmărire"
        domainDetails={domainDetails}
        onChange={onChange}
      />
    </View>
  );
}

// ─── Editor Lectură ───────────────────────────────────────────────────────────
function ReadingEditor({ domainDetails, onChange }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>📚 Lectură</Text>
      <Text style={s.label}>Titlu carte</Text>
      <TextInput style={s.input} value={domainDetails.bookTitle || ''} onChangeText={(v) => onChange({ ...domainDetails, bookTitle: v })} placeholder="Titlul cărții" />
      <Text style={s.label}>Autor</Text>
      <TextInput style={s.input} value={domainDetails.author || ''} onChangeText={(v) => onChange({ ...domainDetails, author: v })} placeholder="Autorul" />
      <View style={s.financialAmountRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>Total pagini</Text>
          <TextInput style={s.input} value={String(domainDetails.totalPages || '')} onChangeText={(v) => /^\d*$/.test(v) && onChange({ ...domainDetails, totalPages: v })} keyboardType="number-pad" placeholder="ex: 300" />
        </View>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={s.label}>Pagini planificate</Text>
          <TextInput style={s.input} value={String(domainDetails.plannedPages || '')} onChangeText={(v) => /^\d*$/.test(v) && onChange({ ...domainDetails, plannedPages: v })} keyboardType="number-pad" placeholder="ex: 30" />
        </View>
      </View>
      <Text style={s.label}>Timp planificat (minute)</Text>
      <TextInput style={s.input} value={String(domainDetails.plannedMinutes || '')} onChangeText={(v) => /^\d*$/.test(v) && onChange({ ...domainDetails, plannedMinutes: v })} keyboardType="number-pad" placeholder="ex: 45" />
      <Text style={s.hint}>📊 La finalizare vei fi întrebat câte pagini ai citit și în cât timp — datele merg la grafice</Text>
    </View>
  );
}

// ─── Editor Cumpărături ───────────────────────────────────────────────────────
function ShoppingEditor({ domainDetails, onChange }) {
  const items = domainDetails.shoppingItems || [{ id: generateId(), name: '', quantity: '', unit: 'buc', pricePerUnit: '', fixedPrice: false, totalPrice: '' }];

  const calcTotal = (item) => {
    if (item.fixedPrice) return Number(item.totalPrice) || 0;
    return (Number(item.quantity) || 0) * (Number(item.pricePerUnit) || 0);
  };

  const updateItem = (index, field, value) => {
    const updated = items.map((item, i) => {
      if (i !== index) return item;
      const newItem = { ...item, [field]: value };
      if (field === 'quantity' || field === 'pricePerUnit') {
        newItem.totalPrice = String(calcTotal(newItem));
      }
      return newItem;
    });
    onChange({ ...domainDetails, shoppingItems: updated });
  };
  const addItem = () => onChange({ ...domainDetails, shoppingItems: [...items, { id: generateId(), name: '', quantity: '', unit: 'buc', pricePerUnit: '', fixedPrice: false, totalPrice: '' }] });
  const removeItem = (index) => { if (items.length === 1) return; onChange({ ...domainDetails, shoppingItems: items.filter((_, i) => i !== index) }); };

  const grandTotal = items.reduce((sum, item) => sum + calcTotal(item), 0);

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🛒 Listă cumpărături</Text>
      <Text style={s.label}>Magazin</Text>
      <TextInput style={s.input} value={domainDetails.storeName || ''} onChangeText={(v) => onChange({ ...domainDetails, storeName: v })} placeholder="Numele magazinului" />
      {items.map((item, index) => (
        <View key={item.id || index} style={[s.billRow, { borderLeftColor: '#E74C3C' }]}>
          <View style={s.financialAmountRow}>
            <TextInput style={[s.input, { flex: 2, marginBottom: 0 }]} value={item.name} onChangeText={(v) => updateItem(index, 'name', v)} placeholder="Produs (ex: roșii)" />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeItem(index)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[s.typeChip, item.fixedPrice && s.typeChipActive, { marginBottom: 6, alignSelf: 'flex-start' }]}
            onPress={() => updateItem(index, 'fixedPrice', !item.fixedPrice)}
          >
            <Text style={[s.typeChipText, item.fixedPrice && s.typeChipTextActive]}>
              {item.fixedPrice ? '✓ Preț fix' : 'Preț fix?'}
            </Text>
          </TouchableOpacity>
          {item.fixedPrice ? (
            <TextInput style={s.input} value={String(item.totalPrice || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateItem(index, 'totalPrice', v)} keyboardType="decimal-pad" placeholder="Preț fix total (lei)" />
          ) : (
            <View style={s.financialAmountRow}>
              <TextInput style={[s.input, { flex: 1 }]} value={String(item.quantity || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateItem(index, 'quantity', v)} keyboardType="decimal-pad" placeholder="Cantitate" />
              <TextInput style={[s.input, { flex: 1, marginLeft: 6 }]} value={item.unit} onChangeText={(v) => updateItem(index, 'unit', v)} placeholder="Unitate (kg, L, buc)" />
              <TextInput style={[s.input, { flex: 1, marginLeft: 6 }]} value={String(item.pricePerUnit || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateItem(index, 'pricePerUnit', v)} keyboardType="decimal-pad" placeholder="Lei/unitate" />
            </View>
          )}
          {calcTotal(item) > 0 && (
            <Text style={[s.hint, { color: '#E74C3C', fontWeight: '700' }]}>
              {item.fixedPrice ? `Preț: ${calcTotal(item).toFixed(2)} lei` : `${item.quantity} ${item.unit} × ${item.pricePerUnit} lei = ${calcTotal(item).toFixed(2)} lei`}
            </Text>
          )}
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addItem}><Text style={s.addItemBtnText}>+ Adaugă produs</Text></TouchableOpacity>
      {grandTotal > 0 && (
        <View style={[s.totalBox, { borderColor: '#E74C3C' }]}>
          <Text style={[s.totalLabel, { color: '#E74C3C' }]}>Total coș: {grandTotal.toFixed(2)} lei</Text>
        </View>
      )}
      <Text style={s.hint}>📊 La finalizare vei confirma prețurile reale și lista merge la Buget</Text>
    </View>
  );
}

// ─── Editor Cursuri ───────────────────────────────────────────────────────────
function CourseEditor({ domainDetails, onChange, availableMinutes }) {
  const emptyCourse = () => ({ id: generateId(), name: '', location: '', days: '', hours: '', sessions: '', pricePerSession: '', total: '' });
  const courses = domainDetails.courses?.length ? domainDetails.courses : [emptyCourse()];

  const updateCourse = (index, field, value) => {
    const updated = courses.map((course, i) => i === index ? { ...course, [field]: value } : course);
    onChange({ ...domainDetails, courses: updated });
  };
  const addCourse = () => onChange({ ...domainDetails, courses: [...courses, emptyCourse()] });
  const removeCourse = (index) => {
    if (courses.length === 1) return;
    onChange({ ...domainDetails, courses: courses.filter((_, i) => i !== index) });
  };

  const totalDuration = getCoursesDurationMinutes(courses);
  const grandTotal = getCoursesTotalCost(courses);
  const allocated = Number(availableMinutes) || 0;
  const overTime = allocated > 0 && totalDuration > allocated;

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🎓 Cursuri</Text>
      <Text style={s.hint}>
        Adaugă unul sau mai multe cursuri. Durata totală (zile + ore) trebuie să încapă în intervalul subtaskului.
      </Text>
      {courses.map((course, index) => {
        const courseDuration = getCourseDurationMinutes(course);
        const courseTotal = getCourseTotalCost(course);
        return (
          <View key={course.id || index} style={[s.billRow, { borderLeftColor: '#9B59B6' }]}>
            <View style={s.financialAmountRow}>
              <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={course.name} onChangeText={(v) => updateCourse(index, 'name', v)} placeholder="Nume curs (ex: Engleză B2)" />
              <TouchableOpacity style={s.removeBtn} onPress={() => removeCourse(index)}><Text style={s.removeBtnText}>✕</Text></TouchableOpacity>
            </View>
            <TextInput style={s.input} value={course.location} onChangeText={(v) => updateCourse(index, 'location', v)} placeholder="Locație (ex: online, București)" />
            <View style={s.financialAmountRow}>
              <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={String(course.days || '')} onChangeText={(v) => /^\d*$/.test(v) && updateCourse(index, 'days', v)} keyboardType="number-pad" placeholder="Durată (zile)" />
              <TextInput style={[s.input, { flex: 1, marginBottom: 0, marginLeft: 6 }]} value={String(course.hours || '')} onChangeText={(v) => /^\d*$/.test(v) && updateCourse(index, 'hours', v)} keyboardType="number-pad" placeholder="Ore" />
            </View>
            <View style={s.financialAmountRow}>
              <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} value={String(course.sessions || '')} onChangeText={(v) => /^\d*$/.test(v) && updateCourse(index, 'sessions', v)} keyboardType="number-pad" placeholder="Nr. ședințe" />
              <TextInput style={[s.input, { flex: 1, marginBottom: 0, marginLeft: 6 }]} value={String(course.pricePerSession || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateCourse(index, 'pricePerSession', v)} keyboardType="decimal-pad" placeholder="Preț/ședință" />
              <TextInput style={[s.input, { flex: 1, marginBottom: 0, marginLeft: 6 }]} value={String(course.total || '')} onChangeText={(v) => /^\d*\.?\d*$/.test(v) && updateCourse(index, 'total', v)} keyboardType="decimal-pad" placeholder="Preț total (opț.)" />
            </View>
            {(courseDuration > 0 || courseTotal > 0) && (
              <Text style={[s.hint, { color: '#5A6A9A' }]}>
                {courseDuration > 0 ? `⏱️ ${formatCourseDuration(courseDuration)}` : ''}
                {courseDuration > 0 && courseTotal > 0 ? ' · ' : ''}
                {courseTotal > 0 ? `💰 ${courseTotal.toFixed(2)} lei` : ''}
              </Text>
            )}
          </View>
        );
      })}
      <TouchableOpacity style={s.addItemBtn} onPress={addCourse}><Text style={s.addItemBtnText}>+ Adaugă curs</Text></TouchableOpacity>
      {(totalDuration > 0 || grandTotal > 0) && (
        <View style={[s.totalBox, { borderColor: overTime ? '#E74C3C' : '#27AE60' }]}>
          <Text style={[s.totalLabel, { color: overTime ? '#E74C3C' : '#27AE60' }]}>
            Durată totală: {formatCourseDuration(totalDuration)}
            {allocated > 0 ? ` din ${formatCourseDuration(allocated)}` : ''}
            {overTime ? ' ⚠️ Depășește intervalul subtaskului!' : ''}
          </Text>
          {grandTotal > 0 && (
            <Text style={[s.totalLabel, { color: '#5A6A9B', marginTop: 4 }]}>Preț total: {grandTotal.toFixed(2)} lei</Text>
          )}
        </View>
      )}
      <Text style={s.hint}>💰 La finalizare, prețul total al cursurilor intră automat în Buget ca cheltuială.</Text>
    </View>
  );
}

// ─── Editor Propuneri (obiectiv cu progres) ───────────────────────────────────
function ProposalEditor({ domainDetails, onChange }) {
  const progress = Number(domainDetails.proposalProgress) || 0;
  const target = Number(domainDetails.proposalTarget) || 0;
  const remaining = Math.max(0, target - progress);

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>🎯 Propuneri / obiectiv</Text>
      <Text style={s.label}>Nume propunere</Text>
      <TextInput style={s.input} value={domainDetails.proposalName || ''} onChangeText={(v) => onChange({ ...domainDetails, proposalName: v })} placeholder="ex: Citesc 4 cărți" />
      <Text style={s.label}>Câte (ținta de atins)</Text>
      <TextInput style={s.input} value={String(domainDetails.proposalTarget || '')} onChangeText={(v) => /^\d*$/.test(v) && onChange({ ...domainDetails, proposalTarget: v })} keyboardType="number-pad" placeholder="ex: 4" />
      <Text style={s.label}>Perioada</Text>
      <View style={s.financialAmountRow}>
        <DateField style={{ flex: 1 }} value={domainDetails.proposalPeriodStart || ''} onChange={(v) => onChange({ ...domainDetails, proposalPeriodStart: v })} placeholder="De la (AAAA-LL-ZZ)" />
        <DateField style={{ flex: 1, marginLeft: 6 }} value={domainDetails.proposalPeriodEnd || ''} onChange={(v) => onChange({ ...domainDetails, proposalPeriodEnd: v })} placeholder="Până la (AAAA-LL-ZZ)" />
      </View>
      <Text style={s.label}>Ora reminderului zilnic</Text>
      {Platform.OS === 'web' ? (
        <input
          type="time"
          value={domainDetails.proposalReminderTime || '19:00'}
          onChange={(e) => onChange({ ...domainDetails, proposalReminderTime: e.target.value })}
          style={{ border: '1px solid #D0D8F0', borderRadius: 10, padding: 10, fontSize: 14 }}
        />
      ) : (
        <TextInput style={s.input} value={domainDetails.proposalReminderTime || ''} onChangeText={(v) => onChange({ ...domainDetails, proposalReminderTime: v })} placeholder="HH:MM" keyboardType="numeric" maxLength={5} />
      )}
      {target > 0 && (
        <View style={[s.totalBox, { borderColor: remaining > 0 ? '#E67E22' : '#27AE60' }]}>
          <Text style={[s.totalLabel, { color: remaining > 0 ? '#E67E22' : '#27AE60' }]}>
            Progres: {progress}/{target}{remaining > 0 ? ` · mai ai ${remaining}` : ' · țintă atinsă'}
          </Text>
        </View>
      )}
      <Text style={s.hint}>
        ⏰ Reminder zilnic la ora setată, în perioada aleasă. Folosește butonul „+1” din lista de subtask-uri pentru a înregistra progresul. Subtaskul nu se poate finaliza până nu atingi ținta.
      </Text>
    </View>
  );
}

// ─── Editor progres zilnic (Viciuri / Reciclare) ─────────────────────────────
function ProgressTrackersEditor({
  icon,
  title,
  field,
  namePlaceholder,
  unitPlaceholder,
  addLabel,
  domainDetails,
  onChange,
}) {
  const normalize = field === 'vices' ? normalizeVices : normalizeRecycleProgress;
  const items = normalize(domainDetails);
  const emptyItem = () => ({
    id: generateId(),
    name: '',
    startAmount: '',
    targetAmount: '',
    unit: '',
    periodStart: '',
    periodEnd: '',
    reminderTime: '19:00',
    entries: [],
  });

  const updateItem = (index, itemField, value) => {
    const updated = items.map((item, i) => (i === index ? { ...item, [itemField]: value } : item));
    onChange({ ...domainDetails, [field]: updated });
  };
  const addItem = () => onChange({ ...domainDetails, [field]: [...items, emptyItem()] });
  const removeItem = (index) => onChange({ ...domainDetails, [field]: items.filter((_, i) => i !== index) });

  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{icon} {title}</Text>
      <Text style={s.hint}>
        Adaugă unul sau mai multe elemente. În fiecare zi vei nota cantitatea curentă,
        iar progresul de la cantitatea de început spre țintă apare în grafic.
      </Text>
      {items.map((item, index) => (
        <View key={item.id || index} style={[s.billRow, { borderLeftColor: '#E67E22' }]}>
          <View style={s.financialAmountRow}>
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0 }]}
              value={item.name}
              onChangeText={(v) => updateItem(index, 'name', v)}
              placeholder={namePlaceholder}
            />
            <TouchableOpacity style={s.removeBtn} onPress={() => removeItem(index)}>
              <Text style={s.removeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={s.financialAmountRow}>
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0 }]}
              value={String(item.startAmount)}
              onChangeText={(v) => /^\d*[.,]?\d*$/.test(v) && updateItem(index, 'startAmount', v)}
              keyboardType="decimal-pad"
              placeholder="Cantitate început"
            />
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0, marginLeft: 6 }]}
              value={String(item.targetAmount)}
              onChangeText={(v) => /^\d*[.,]?\d*$/.test(v) && updateItem(index, 'targetAmount', v)}
              keyboardType="decimal-pad"
              placeholder="Cantitate finală (țintă)"
            />
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0, marginLeft: 6 }]}
              value={item.unit}
              onChangeText={(v) => updateItem(index, 'unit', v)}
              placeholder={unitPlaceholder}
            />
          </View>
          <Text style={s.label}>Perioada</Text>
          <View style={s.financialAmountRow}>
            <DateField
              style={{ flex: 1 }}
              value={item.periodStart}
              onChange={(v) => updateItem(index, 'periodStart', v)}
              placeholder="De la (AAAA-LL-ZZ)"
            />
            <DateField
              style={{ flex: 1, marginLeft: 6 }}
              value={item.periodEnd}
              onChange={(v) => updateItem(index, 'periodEnd', v)}
              placeholder="Până la (AAAA-LL-ZZ)"
            />
          </View>
          <Text style={s.label}>Ora reminderului zilnic</Text>
          {Platform.OS === 'web' ? (
            <input
              type="time"
              value={item.reminderTime || '19:00'}
              onChange={(e) => updateItem(index, 'reminderTime', e.target.value)}
              style={{ border: '1px solid #D0D8F0', borderRadius: 10, padding: 10, fontSize: 14 }}
            />
          ) : (
            <TextInput
              style={s.input}
              value={item.reminderTime || ''}
              onChangeText={(v) => updateItem(index, 'reminderTime', v)}
              placeholder="HH:MM"
              keyboardType="numeric"
              maxLength={5}
            />
          )}
        </View>
      ))}
      <TouchableOpacity style={s.addItemBtn} onPress={addItem}>
        <Text style={s.addItemBtnText}>{addLabel}</Text>
      </TouchableOpacity>
      <Text style={s.hint}>
        ⏰ Reminder zilnic la ora setată, în perioada aleasă. Folosește câmpul
        „Cantitate azi” din detaliile taskului pentru a nota cantitatea zilnică —
        progresul apare în grafic.
      </Text>
    </View>
  );
}

// ─── Componentă principală ────────────────────────────────────────────────────
export default function SubTaskSpecialEditor({ kind, domainDetails, onChange, availableMinutes }) {
  switch (kind) {
    case SUBTASK_KINDS.INCOME:
      return <BudgetEditor kind={kind} domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.EXPENSE:
      return <BudgetEditor kind={kind} domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.BILL:
      return <BillEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.HOME_ACTIVITY:
      return <WorkActivityEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.CAR_INSURANCE:
      return <CarInsuranceEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.CAR_SERVICE:
      return <CarServiceEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.CAR_TIRES:
      return <CarTiresEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.CAR_FUEL:
      return <CarFuelEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.VACATION_PLAN:
      return <VacationEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.WORK_ACTIVITY:
      return <WorkActivityEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.BIRTHDAY:
    case SUBTASK_KINDS.HOLIDAY:
      return <CelebrationEditor domainDetails={domainDetails} onChange={onChange} kind={kind} />;
    case SUBTASK_KINDS.GYM:
      return <GymEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.MEDICATION:
      return <MedicationEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.MEDICAL_VISIT:
      return <MedicalVisitEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.VICE:
      return (
        <ProgressTrackersEditor
          icon="🚭"
          title="Viciuri"
          field="vices"
          namePlaceholder="Nume viciu (ex: Fumat, Alcool)"
          unitPlaceholder="Unitate (țigări, litri)"
          addLabel="+ Adaugă viciu"
          domainDetails={domainDetails}
          onChange={onChange}
        />
      );
    case SUBTASK_KINDS.RECYCLE:
      return <RecycleEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.READING:
      return <ReadingEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.COURSE:
      return <CourseEditor domainDetails={domainDetails} onChange={onChange} availableMinutes={availableMinutes} />;
    case SUBTASK_KINDS.PROPOSAL:
      return <ProposalEditor domainDetails={domainDetails} onChange={onChange} />;
    case SUBTASK_KINDS.SHOPPING:
      return <ShoppingEditor domainDetails={domainDetails} onChange={onChange} />;
    default:
      return null;
  }
}

// ─── Verifică dacă un kind are editor special ─────────────────────────────────
export function hasSpecialEditor(kind) {
  return Object.values(SUBTASK_KINDS).includes(kind);
}

const s = StyleSheet.create({
  section: { backgroundColor: '#F8FAFF', borderRadius: 12, padding: 14, marginTop: 10, borderWidth: 1.5, borderColor: '#E8EDFF' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#2C3E6B', marginBottom: 10 },
  label: { fontSize: 13, fontWeight: '600', color: '#5A6A9A', marginBottom: 6, marginTop: 10 },
  hint: { fontSize: 11, color: '#9BA8C0', marginTop: 8, lineHeight: 16 },
  input: { borderWidth: 1.5, borderColor: '#D0D8F0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#2C3E6B', backgroundColor: '#fff', marginBottom: 6 },
  textArea: { height: 70, textAlignVertical: 'top' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  typeChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: '#E8EDFF', borderWidth: 1.5, borderColor: '#D0D8F0' },
  typeChipActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  typeChipText: { fontSize: 12, fontWeight: '600', color: '#5A6A9A' },
  typeChipTextActive: { color: '#fff' },
  financialRow: { backgroundColor: '#fff', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E8EDFF' },
  financialAmountRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  amountInput: { flex: 1, marginBottom: 0 },
  removeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FDECEA', alignItems: 'center', justifyContent: 'center' },
  removeBtnText: { color: '#E74C3C', fontWeight: '700', fontSize: 14 },
  addItemBtn: { borderWidth: 1.5, borderColor: '#4A6CF7', borderStyle: 'dashed', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  addItemBtnText: { color: '#4A6CF7', fontWeight: '700', fontSize: 13 },
  addItemsRow: { flexDirection: 'row', marginTop: 4 },
  totalBox: { borderWidth: 1.5, borderRadius: 10, padding: 10, marginTop: 6, alignItems: 'center' },
  totalLabel: { fontSize: 14, fontWeight: '800' },
  balanceBox: { backgroundColor: '#F8FAFF', borderRadius: 10, padding: 10, marginTop: 6 },
  balanceIncome: { fontSize: 13, color: '#27AE60', fontWeight: '700' },
  balanceExpense: { fontSize: 13, color: '#E74C3C', fontWeight: '700' },
  balanceTotal: { fontSize: 14, fontWeight: '800', marginTop: 4 },
  billRow: { backgroundColor: '#fff', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E8EDFF', borderLeftWidth: 3, borderLeftColor: '#D0D8F0' },
  hotelCard: { backgroundColor: '#fff', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E8EDFF' },
  hotelSubtotal: { fontSize: 12, color: '#4A6CF7', fontWeight: '700', marginTop: 4 },
});
