import React, { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import {
  Alert,
  FormGroup,
  FormHelperText,
  HelperText,
  HelperTextItem,
} from '@patternfly/react-core';
import {
  MultiTypeaheadSelect,
  TypeaheadSelect,
} from '@patternfly/react-templates';
import Immutable from 'seamless-immutable';
import { sprintf, translate as __ } from 'foremanReact/common/I18n';
import { DEBOUNCE_API } from '../../JobWizardConstants';

export const maxResults = 100;

const SCOPED_SEARCH_CHAR_PATTERN = /[=^~<>!()|"'\\]/;
const SCOPED_SEARCH_KEYWORD_PATTERN = /\b(and|or|not)\b/i;

const containsScopedSearchSyntax = text => {
  const value = text?.trim();
  if (!value) return false;
  return (
    SCOPED_SEARCH_CHAR_PATTERN.test(value) ||
    SCOPED_SEARCH_KEYWORD_PATTERN.test(value)
  );
};

const noOptionsFoundMessage = filter =>
  sprintf(__('No results found for "%s"'), filter);

export const SearchSelect = ({
  name,
  selected,
  setSelected,
  placeholderText,
  useNameSearch,
  apiKey,
  url,
  isMulti,
  setLabel,
  warnOnScopedSearchSyntax,
}) => {
  const [onSearch, response] = useNameSearch(apiKey, url);
  const [typingTimeout, setTypingTimeout] = useState(null);
  const [typeaheadFilter, setTypeaheadFilter] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current) {
      onSearch(selected.name || '');
      initializedRef.current = true;
    }
  }, [onSearch, selected.name]);

  const results = Immutable.asMutable(response?.results || []);
  const selectedItems = Array.isArray(selected) ? selected : [];
  const selectedIds = new Set(selectedItems.map(item => item.id));
  const options = results.map((result, index) => ({
    value: result.id ?? index,
    content: setLabel(result) ?? '',
    selected: isMulti
      ? selectedIds.has(result.id)
      : selected?.id != null && result.id === selected.id,
  }));
  const seen = new Set(options.map(option => option.value));
  if (isMulti) {
    selectedItems.forEach(item => {
      if (item?.id != null && !seen.has(item.id)) {
        options.push({
          value: item.id,
          content: setLabel(item) ?? '',
          selected: true,
        });
      }
    });
  }
  if (response.subtotal > maxResults) {
    options.unshift({
      value: '__too_many__',
      content: sprintf(
        __('You have %s results to display. Showing first %s results'),
        response.subtotal,
        maxResults
      ),
      description: __('Please refine your search.'),
      isDisabled: true,
      isAriaDisabled: true,
    });
  }

  const autoSearch = searchTerm => {
    if (warnOnScopedSearchSyntax && containsScopedSearchSyntax(searchTerm)) {
      return;
    }
    if (typingTimeout) clearTimeout(typingTimeout);
    setTypingTimeout(setTimeout(() => onSearch(searchTerm), DEBOUNCE_API));
  };
  const showSearchSyntaxWarning =
    warnOnScopedSearchSyntax && containsScopedSearchSyntax(typeaheadFilter);
  const searchSyntaxMessage = __(
    'Search operators are only supported when using the Search query filter. Switch to Search query or type a plain name to filter.'
  );
  const onInputChange = value => {
    const filter = value || '';
    setTypeaheadFilter(filter);
    autoSearch(filter);
  };
  const toggleProps = {
    ouiaId: name,
    className: 'without_select2',
    'aria-label': `${name} toggle`,
    ...(showSearchSyntaxWarning ? { status: 'danger' } : {}),
  };
  const sharedProps = {
    ouiaId: `${name}-menu`,
    onInputChange,
    onToggle: setIsOpen,
    placeholder: placeholderText,
    maxMenuHeight: '45vh',
    toggleProps,
    noOptionsFoundMessage,
  };

  const select = isMulti ? (
    <MultiTypeaheadSelect
      {...sharedProps}
      initialOptions={options}
      initialInputValue=""
      labelProps={{ hidden: true, style: { display: 'none' } }}
      onSelectionChange={(_event, ids) => {
        if (ids.includes('__too_many__')) {
          return;
        }
        setSelected(currentSelected => {
          const current = Array.isArray(currentSelected) ? currentSelected : [];
          const byId = new Map(current.map(item => [item.id, item]));
          results.forEach(result => {
            if (result?.id != null) {
              byId.set(result.id, result);
            }
          });
          return ids.map(id => byId.get(id)).filter(Boolean);
        });
      }}
    />
  ) : (
    <TypeaheadSelect
      {...sharedProps}
      selectOptions={options}
      noOptionsAvailableMessage={__('No options are available')}
      onSelect={(_event, selection) => {
        const result = results.find(item => item.id === selection);
        if (result) {
          setSelected(result);
        }
      }}
      onClearSelection={() => setSelected({})}
    />
  );

  return (
    <div className="job-wizard-typeahead-filter">
      <FormGroup fieldId={`${name}-typeahead-filter`} hasNoPaddingTop isStack>
        {select}
        {!isOpen && typeaheadFilter && (
          <FormHelperText>
            <HelperText>
              <HelperTextItem>
                {sprintf(__('Current filter: %s'), typeaheadFilter)}
              </HelperTextItem>
            </HelperText>
          </FormHelperText>
        )}
        {showSearchSyntaxWarning && (
          <Alert
            ouiaId={`${name}-search-syntax-warning`}
            variant="danger"
            isInline
            title={searchSyntaxMessage}
          />
        )}
      </FormGroup>
    </div>
  );
};

SearchSelect.propTypes = {
  name: PropTypes.string,
  selected: PropTypes.oneOfType([PropTypes.object, PropTypes.array]),
  setSelected: PropTypes.func.isRequired,
  setLabel: PropTypes.func.isRequired,
  placeholderText: PropTypes.string,
  apiKey: PropTypes.string.isRequired,
  url: PropTypes.string,
  useNameSearch: PropTypes.func.isRequired,
  isMulti: PropTypes.bool,
  warnOnScopedSearchSyntax: PropTypes.bool,
};

SearchSelect.defaultProps = {
  name: 'typeahead select',
  selected: {},
  placeholderText: '',
  url: '',
  isMulti: false,
  warnOnScopedSearchSyntax: false,
};
